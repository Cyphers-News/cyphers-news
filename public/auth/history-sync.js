// ====================== History sync (accounts) ======================
//
// Mirrors the History Table into public.history_entries for signed-in users,
// so it survives a refresh and follows them between devices. Signed-out
// visitors are untouched: the calculator keeps working entirely in memory
// exactly as it did before, and nothing here runs for them.
//
// The same history can be open in several places: on a phone and on a computer,
// or here and in the site's Saved page in another tab (its half of this is
// src/components/community/history-sync.ts). So this table may be older than
// the account at any moment and is never written over it. Only what was
// entered, moved or taken out here is changed there, row by row, and what was
// changed elsewhere comes into this table.
//
// Change detection: sHistory is mutated from about a dozen places across
// calc.js, highlighter.js, init-variables.js and export-csv.js, several of them
// inline handlers. Rather than patch every one of those call sites (easy to
// miss one, and it would fight future upstream changes), this watches for the
// array's contents changing and reacts. The check is a cheap rolling hash, so
// it costs nothing on a quiet page.

var histSyncEnabled = false
var histSyncLastHash = null     // hash of the table when it was last in step with the account, or on its way there; null when that is not certain
var histSyncRows = []           // the account's rows as this table last knew them, in order: { id, phrase, position, created_at, updated_at }
var histSyncUnsure = new Map()  // phrases the account may have or not, whatever it had before: the table decides. Each with a mark of its last entering or sending: { sent, moved }
var histSyncWrote = 0           // how many rows were written here since the account was last looked at
var histSyncTooLong = new Set() // phrases the account has refused
var histSyncTimer = null
var histSyncUnderWay = null     // the round with the account under way, for whoever waits for it
var histSyncSaving = false      // whether that one has something to save, or only looks
var histSyncPending = false
var histSyncOwed = false        // a look at the account is due: something may have changed there since it was last asked
var histSyncAskedAt = 0
var histSyncLoaded = false      // don't push anything before the first load
var histSyncLoading = false
var histSyncStatusEl = null
var histSyncRetryHash = null
var histSyncRetryCount = 0
var histSyncRetryAt = 0

var HIST_SYNC_TICK_MS = 1200    // how often to look for a change
var HIST_SYNC_QUIET_MS = 900    // wait for edits to settle before writing
var HIST_SYNC_MAX = 2000        // safety cap on rows per user
var HIST_SYNC_RETRY_DELAYS = [5000, 30000, 120000]

// djb2 over the joined history; the separator cannot appear in a phrase
function histHash(arr) {
	var s = arr.join("\u0000")
	var h = 5381
	for (var i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0
	return arr.length + ":" + h.toString(36)
}

function histSyncSetStatus(text, kind) {
	if (histSyncStatusEl === null) histSyncStatusEl = document.getElementById("histSyncStatus")
	if (histSyncStatusEl === null) return
	histSyncStatusEl.textContent = text || ""
	histSyncStatusEl.className = "histSyncStatus" + (kind ? " histSync-" + kind : "")
	histSyncStatusEl.classList.toggle("hideValue", !text)
}

// ---- load -------------------------------------------------------------

// Shared with the Saved page. Keep a per-account generation across reloads.
// A leading ! means the confirmed clear has not reached the account yet.
// The marker contains no phrase text. Only a successful write acknowledges it.
// It begins with the time of the clear, in base 36.
var histClearVersion = 0
var histGeneration = ""
var histLoadSerial = 0
function histClearKey(uid) { return "cyphers.history.clear.v1." + uid }
var histUnwritten = {} // a marker that found no room in the browser's storage, or was refused there
function histMarker(uid) {
	if (histUnwritten[uid]) return histUnwritten[uid]
	try { return localStorage.getItem(histClearKey(uid)) || "" } catch (e) { return "" }
}
function histWriteMarker(uid, value) {
	delete histUnwritten[uid]
	try { localStorage.setItem(histClearKey(uid), value) } catch (e) { histUnwritten[uid] = value }
}
function histLocked(uid, task) {
	if (typeof navigator !== "undefined" && navigator.locks) return navigator.locks.request(histClearKey(uid), task)
	return task()
}
function histObserveClear() {
	if (!histSyncEnabled || !authUser) return
	var token = histMarker(authUser.id).replace(/^!/, "")
	if (!token || token === histGeneration) return
	histGeneration = token
	histClearVersion++
	clearHistoryTable(true)
	histSyncRowsCleared()
	histSyncLastHash = histHash([])
	histSyncPending = false
	histSyncResetRetry()
	histSyncSetStatus("History cleared in another tab", "ok")
}
function histSyncTableCleared() {
	histClearVersion++
	if (typeof authUser !== "undefined" && authUser) {
		// not before anything this table knows of, should this device's clock be slow
		var time = Math.max(Date.now(), (Date.parse(histSyncNewest()) || 0) + 1)
		histGeneration = time.toString(36) + "-" + Math.random().toString(36).slice(2)
		histWriteMarker(authUser.id, "!" + histGeneration)
	}
	histSyncRowsCleared()
	histSyncLastHash = null
	histSyncResetRetry()
	return histSyncFlush()
}
function histSyncRowsCleared() {
	histSyncRows = []
	histSyncSentHash = null
	histSyncUnsure.forEach(function (mark, p) { if (!mark.sent) histSyncUnsure.delete(p) })
}

function histSyncForget() {
	histSyncRows = []
	histSyncUnsure.clear()
	histSyncLastHash = null
}

// Entered in the table. It may stand there already, or behind a match filter,
// while another device has taken it out.
function histSyncEntered(phrase) {
	var before = histSyncUnsure.get(phrase)
	if (histSyncEnabled) histSyncUnsure.set(phrase, { sent: !!before && before.sent })
}

// The phrases of the list that were entered here and may not be in the account
// yet. For one that is only on its way to a new place the account has the
// word: should it be gone there, it was taken out elsewhere.
function histSyncNew(list, unsure) {
	return new Set(list.filter(function (p) { return unsure.has(p) && !unsure.get(p).moved }))
}

// A clear the account has not heard of yet. It takes out what was there at the
// time, and leaves what was put in since, on another device or here: it may
// have had to wait for a connection, or for the next visit. A phrase that was
// on its way there at that moment gets there a little later than the clear was
// pressed (`late`): the round that tells of the clear waits for it, sees it and
// takes it out, and only then the account has heard. A page that is left has no
// such round any more: the clear takes what got there in the next seconds too,
// unless something was entered here since.
function histSyncClearAccount(client, uid, leaving) {
	var marker = histMarker(uid)
	if (marker.charAt(0) !== "!") return Promise.resolve()
	var time = parseInt(marker.slice(1), 36) || Date.now()
	var late = histSyncUnsure.size > 0
	if (leaving && late && histSyncSnapshot().length === 0) time += 10000
	return client.from("history_entries").delete().eq("user_id", uid).lte("updated_at", new Date(time).toISOString())
		.then(function (res) {
			if (res.error) throw res.error
			if (!late && histMarker(uid) === marker) histClearHeard(uid)
		})
}
function histClearHeard(uid) {
	var marker = histMarker(uid)
	if (marker.charAt(0) === "!") histWriteMarker(uid, marker.slice(1))
}

// ---- the table and the account's rows ----------------------------------

function histPhrases(rows) {
	return rows.map(function (r) { return r.phrase })
}

// The phrases that are in both lists and kept their order; every other one in
// `now` is new or was moved. As many as can be: the longest rising run of their
// old places, without those known to have been entered again (`entered`).
function histSyncStayed(was, now, entered) {
	var place = new Map(was.map(function (p, i) { return [p, i] }))
	var both = now.filter(function (p) { return place.has(p) && !entered.has(p) })
	var ends = [] // ends[n]: the last of the best run of n + 1 phrases so far
	var before = []
	var last = -1
	both.forEach(function (p, i) {
		var lo = 0, hi = ends.length
		while (lo < hi) {
			var mid = (lo + hi) >> 1
			if (place.get(both[ends[mid]]) < place.get(p)) lo = mid + 1
			else hi = mid
		}
		before[i] = lo > 0 ? ends[lo - 1] : -1
		if (lo === ends.length) last = i
		ends[lo] = i
	})
	var stayed = new Set()
	for (; last >= 0; last = before[last]) stayed.add(both[last])
	return stayed
}

// The account's list as it is today (`held`) with what was done in the table
// since it was last in step: `was` is the list as it was then, `now` the table.
// What was entered or moved at one end stays at that end, anything else stays
// after the phrase before it. A phrase of `unsure` is in or out as the table
// says; for the rest, one that has gone from the account was taken out
// elsewhere, and one that is new there was entered elsewhere.
function histSyncCarry(was, now, held, unsure) {
	var had = new Set(was), has = new Set(now), there = new Set(held)
	var entered = histSyncNew(now, unsure)
	var stayed = histSyncStayed(was, now, entered)
	var placed = new Set(), after = new Map()
	var run = [], first = run
	now.forEach(function (p) {
		if (there.has(p) && !had.has(p)) return // entered here as well: it stays where the account has it
		if (there.has(p) && stayed.has(p)) { run = []; after.set(p, run) }
		else if (there.has(p) || !had.has(p) || entered.has(p)) { run.push(p); placed.add(p) }
	})
	var out = first === run ? [] : first.slice()
	held.forEach(function (p) {
		if (placed.has(p) || (!has.has(p) && (had.has(p) || unsure.has(p)))) return
		out.push(p)
		if (after.has(p) && after.get(p) !== run) after.get(p).forEach(function (q) { out.push(q) })
	})
	return out.concat(run)
}

// What makes the account's rows into this list: the ones to take out, and the
// ones to put in or to move, with their places. A phrase that comes between
// two others gets a place between theirs. Where none is free, the ones after
// it move on too, unless the account could not be asked first: with `entered`,
// what was entered here, no row changes but those of the phrases themselves.
// `next` is all of them as they are afterwards.
function histSyncChange(rows, list, entered) {
	var known = new Map(rows.map(function (r) { return [r.phrase, r] }))
	var wanted = new Set(list)
	var stayed = histSyncStayed(histPhrases(rows), list, entered || new Set())
	var put = [], next = []
	var low = null // the place of the last one that stays where it is
	var staying = function (i) {
		while (i < list.length && !stayed.has(list[i])) i++
		return i
	}
	for (var i = 0; i < list.length; i++) {
		var end = staying(i)
		while (!entered && low !== null && end > i && end < list.length && known.get(list[end]).position - low <= end - i) end = staying(end + 1)
		var place = low !== null ? low + 1 : end < list.length ? known.get(list[end]).position - (end - i) : 0
		for (; i < end; i++, place++) {
			var row = known.get(list[i])
			if (!row || row.position !== place) {
				row = { id: row && row.id, phrase: list[i], position: place }
				put.push(row)
			}
			next.push(row)
		}
		if (i < list.length) {
			next.push(known.get(list[i]))
			low = known.get(list[i]).position
		}
	}
	return { out: rows.filter(function (r) { return !wanted.has(r.phrase) }), put: put, next: next }
}

// The last time any of the known rows was changed. (The API writes the times
// so that they sort as text.)
function histSyncNewest() {
	return histSyncRows.reduce(function (time, r) { return r.updated_at > time ? r.updated_at : time }, "")
}

// Whether the account is still as this table knows it: as many rows, and the
// last changed ones are those written here, followed by the last one before
// them. A small question, asked before each save. Without a connection the
// library would ask it for seven seconds; when there is something to save the
// member is told at once, and the watcher tries again.
function histSyncAsKnown(client, uid) {
	return client.from("history_entries")
		.select("updated_at", { count: "exact" })
		.eq("user_id", uid)
		.order("updated_at", { ascending: false })
		.range(0, histSyncWrote)
		.retry(!histSyncSaving)
		.then(function (res) {
			if (res.error) throw res.error
			var known = histSyncRows.map(function (r) { return r.updated_at }).sort().reverse()
			return res.count === known.length && res.data.length === Math.min(histSyncWrote + 1, known.length) &&
				res.data.every(function (r, i) { return r.updated_at === known[i] })
		})
}

// Whose rows the table holds. On a shared computer the calculator can stay
// open while one member logs out and another logs in, in another tab.
var histSyncOwner = null
var histSyncAway = null // what stood in the table when that member logged out

// The order of the account's rows: of two at the same place, the one that
// Saved put back there later comes first.
function histSyncInOrder(rows) {
	return rows.sort(function (a, b) {
		return a.position - b.position || (a.created_at < b.created_at) - (a.created_at > b.created_at) || (a.id < b.id ? -1 : 1)
	})
}

// Every saved row, in order. The API hands out 1,000 at a time: a list cut
// short there would be taken for the whole one. They are asked for by id, so
// that what is put in or taken out elsewhere between two answers moves none of
// the others.
function histSyncRead(client, uid, rows) {
	var ask = client.from("history_entries")
		.select("id, phrase, position, created_at, updated_at", { count: "exact" })
		.eq("user_id", uid)
	if (rows.length > 0) ask = ask.gt("id", rows[rows.length - 1].id)
	return ask.order("id", { ascending: true }).limit(1000)
		.then(function (res) {
			if (res.error) throw res.error
			if (!Array.isArray(res.data) || res.data.some(function (r) {
				return !r || typeof r.phrase !== "string" || r.phrase.length === 0
			})) throw new Error("Invalid saved history")
			rows = rows.concat(res.data)
			return res.data.length > 0 && res.data.length < res.count ? histSyncRead(client, uid, rows) : histSyncInOrder(rows)
		})
}

// The account's rows as just read: what was changed elsewhere comes into the
// table, and what was done here since stays in it.
function histSyncTake(rows) {
	var list = histSyncCarry(histPhrases(histSyncRows), histSyncSnapshot(), histPhrases(rows), histSyncUnsure)
	histSyncRows = rows
	histSyncShow(list)
}

// While a match filter is on, the whole list is in userHistory and the table
// shows only what matches: a phrase from elsewhere is there when it goes off.
// The member may be busy in the table: a name being typed for it stays open
// (it is drawn when that is done), and a row marked to be moved stays marked.
function histSyncShow(list) {
	var now = histSyncSnapshot()
	if (now.length === list.length && now.every(function (p, i) { return p === list[i] })) return
	var marked = sHistory[prevPhrID]
	if (userHistory.length > 0) {
		var has = new Set(list)
		userHistory = list
		sHistory = sHistory.filter(function (p) { return has.has(p) })
	} else {
		sHistory = list
	}
	histDisplayOrder = null
	if (document.querySelector(".mPEdit") === null) updateHistoryTable()
	prevPhrID = sHistory.indexOf(marked)
	$('.HistoryTable .hP[data-ind="' + prevPhrID + '"]').addClass("selectedPhrase")
}

// Called once the user is known to be signed in. Merges rather than replaces:
// what the same member, or nobody yet, has put on the screen is kept, and
// saved phrases are added around it, so signing in never destroys work in
// progress.
function histSyncLoad() {
	var version = histClearVersion
	var left = histSyncSent
	var client = getAuthClient()
	if (client === null || authUser === null) return Promise.resolve()

	var uid = authUser.id
	if (histSyncOwner !== null && histSyncOwner !== uid) {
		// another member's phrases are not work in progress of this one
		clearHistoryTable(true)
		histSyncForget()
	} else if (histSyncAway !== null) {
		// The same member again. What was taken out of the table while nobody
		// was logged in was no change to the account, and comes back.
		var here = new Set(histSyncSnapshot()), away = histSyncAway
		var stands = function (p) { return here.has(p) || !away.has(p) }
		histSyncRows = histSyncRows.filter(function (r) { return stands(r.phrase) })
		histSyncUnsure.forEach(function (_, p) { if (!stands(p)) histSyncUnsure.delete(p) })
	}
	histSyncAway = null
	histSyncOwner = uid
	var serial = ++histLoadSerial
	histGeneration = histMarker(uid).replace(/^!/, "")
	histSyncLoaded = false // also gate saves while a retry is pending
	histSyncLoading = true
	histSyncOwed = false
	histSyncAskedAt = Date.now()
	histSyncSetStatus("Loading saved history…", "busy")
	var counts = function () { return !!authUser && uid === authUser.id && serial === histLoadSerial }

	var clearing = histMarker(uid).charAt(0) === "!"
	return left
		.then(function () { return clearing ? histLocked(uid, function () { return counts() ? histSyncClearAccount(client, uid) : null }) : null })
		.then(function () { return histSyncRead(client, uid, []) })
		.then(function (rows) {
			if (!counts()) return
			histObserveClear()
			// cleared while these rows were on their way, or something was sent on leaving: they are from before that
			if (version !== histClearVersion || left !== histSyncSent) return histSyncLoad()

			// union, saved order first, then anything typed before signing in
			var local = histSyncSnapshot().length
			histSyncTake(rows)
			histSyncLoaded = true
			histSyncLoading = false
			histSyncLastHash = histHash(histPhrases(rows))
			histSyncSentHash = null
			histSyncResetRetry()

			var added = histSyncSnapshot().length - local
			if (added > 0) {
				histSyncSetStatus("Restored " + added + (added === 1 ? " phrase" : " phrases"), "ok")
				if (typeof displayCalcNotification === "function") {
					displayCalcNotification("Restored " + added + (added === 1 ? " saved phrase" : " saved phrases"), 2200)
				}
			} else {
				histSyncSetStatus("Synced", "ok")
			}

			// local had phrases the server did not, push them straight away
			return histSyncFlush()
		})
		.catch(function (err) {
			if (!counts()) return
			histSyncLoaded = false // unknown remote history must never be overwritten
			histSyncLoading = false
			histSyncRecordFailure(histHash(histSyncSnapshot())) // the watcher below tries again, and anew with every phrase entered
			histSyncSetStatus("Sync unavailable", "warn")
			console.warn("history sync load failed:", err.message || err)
		})
}

// ---- save -------------------------------------------------------------

// Match filtering temporarily replaces sHistory with a visible subset and
// keeps the complete list in userHistory. Reconciliation must use the complete
// list or a filtered view can be mistaken for an intentional deletion.
// One that stands in the table twice counts once.
function histSyncSnapshot() {
	return Array.from(new Set(historyUnfiltered()))
}

function histSyncResetRetry() {
	histSyncRetryHash = null
	histSyncRetryCount = 0
	histSyncRetryAt = 0
}

function histSyncPrepareRetry(hash) {
	if (histSyncRetryHash === hash) return
	histSyncRetryHash = hash
	histSyncRetryCount = 0
	histSyncRetryAt = 0
}

function histSyncRetryAllowed(hash) {
	histSyncPrepareRetry(hash)
	if (histSyncRetryCount > HIST_SYNC_RETRY_DELAYS.length) return false
	return Date.now() >= histSyncRetryAt
}

function histSyncRecordFailure(hash) {
	histSyncPrepareRetry(hash)
	histSyncRetryCount += 1
	if (histSyncRetryCount <= HIST_SYNC_RETRY_DELAYS.length) {
		histSyncRetryAt = Date.now() + HIST_SYNC_RETRY_DELAYS[histSyncRetryCount - 1]
		return false
	}
	histSyncRetryAt = Number.POSITIVE_INFINITY
	return true
}

// What the account cannot hold (the table's own rules there, one it has refused
// before, and half an emoji) would keep the rest of its request from being
// saved too.
function histSyncFits(phrase) {
	return phrase.replace(/ /g, "") !== "" && Array.from(phrase).length <= 2000 && !/[\u0000\ud800-\udfff]/u.test(phrase) && !histSyncTooLong.has(phrase)
}

// The rows to send: those put in or moved, and those of `doubt` as well, even
// if they stand where they should. Entered again, a phrase is newer than a
// clear pressed elsewhere before that. Above the cap nothing new goes; what is
// taken out or moved still does.
function histSyncToSend(change, doubt) {
	var put = new Set(change.put)
	var full = change.next.length > HIST_SYNC_MAX
	return change.next.filter(function (r) { return (put.has(r) || doubt.has(r.phrase)) && (r.id || (!full && histSyncFits(r.phrase))) })
}

// Phrase text stays in the body of the request, never in a URL: rows go out by
// id. Gives back the ids of those that were there.
function histSyncRemove(client, rows) {
	return client.from("history_entries").delete().in("id", rows.map(function (r) { return r.id })).select("id")
		.then(function (res) {
			if (res.error) throw res.error
			return res.data.map(function (r) { return r.id })
		})
}
var histSyncPutting = new AbortController() // stops what has not left yet
function histSyncPut(client, uid, rows) {
	return client.from("history_entries")
		.upsert(rows.map(function (r) { return { user_id: uid, phrase: r.phrase, position: r.position } }), { onConflict: "user_id,phrase" })
		.select("id, phrase, position, created_at, updated_at")
		.abortSignal(histSyncPutting.signal)
		.then(function (res) {
			if (res.error && res.error.code === "54000") { // one of them has no room in the account's index: which?
				if (rows.length === 1) { histSyncTooLong.add(rows[0].phrase); return [] }
				var half = rows.length >> 1
				return Promise.all([histSyncPut(client, uid, rows.slice(0, half)), histSyncPut(client, uid, rows.slice(half))])
					.then(function (answers) { return answers.flat() })
			}
			if (res.error) throw res.error
			return res.data
		})
}
function histSyncChunks(rows, size) {
	var out = []
	for (var i = 0; i < rows.length; i += size) out.push(rows.slice(i, i + size))
	return out
}

// These rows go out, and these come in or move (`entered`: those of them that
// were entered here). Every answer counts as soon as it is here, whatever
// becomes of the others: whoever changes one of its phrases from then on has
// the last word. The ones without an answer stay in histSyncUnsure, and so do
// all of them when a clear is on its way as well and may get there after them.
function histSyncSend(client, uid, out, put, entered) {
	var version = histClearVersion
	var clearing = histMarker(uid).charAt(0) === "!"
	var counts = function () { return histSyncOwner === uid && !clearing }
	var sent = { sent: true }, moved = { sent: true, moved: true }
	out.forEach(function (r) { histSyncUnsure.set(r.phrase, sent) })
	put.forEach(function (r) { histSyncUnsure.set(r.phrase, r.id && !entered.has(r.phrase) ? moved : sent) })
	var known = function (p) { // unless it was entered or sent once more meanwhile, or the history cleared: then the next round has to see
		var mark = histSyncUnsure.get(p)
		if (version === histClearVersion && (mark === sent || mark === moved)) histSyncUnsure.delete(p)
	}
	var requests = histSyncChunks(out, 100).map(function (part) {
		return histSyncRemove(client, part).then(function (ids) {
			if (!counts()) return
			histSyncRows = histSyncRows.filter(function (r) { return !part.some(function (gone) { return gone.id === r.id }) })
			// one that was not there may have been entered anew elsewhere: the next round sees
			part.forEach(function (r) { if (ids.indexOf(r.id) > -1) histSyncUnsure.delete(r.phrase) })
		})
	}).concat(histSyncChunks(put, 200).map(function (part) {
		return histSyncPut(client, uid, part).then(function (answers) {
			if (!counts()) return
			// one that was only to move, and was made anew by that, had been taken out elsewhere: it leaves the table, and the next round takes it out again
			var gone = new Set(histPhrases(answers.filter(function (r) { return histSyncUnsure.get(r.phrase) === moved && r.created_at === r.updated_at })))
			var rows = new Map(histSyncRows.map(function (r) { return [r.phrase, r] }))
			answers.forEach(function (r) { rows.set(r.phrase, r) })
			histSyncRows = histSyncInOrder(Array.from(rows.values()))
			histSyncWrote += answers.length
			histPhrases(part).forEach(known)
			if (gone.size > 0) histSyncShow(histSyncSnapshot().filter(function (p) { return !gone.has(p) }))
		})
	}))
	return Promise.allSettled(requests).then(function (all) {
		var failed = all.filter(function (r) { return r.status === "rejected" })
		if (failed.length < all.length) histSyncTell()
		if (failed.length > 0) throw failed[0].reason
	})
}

// Another tab of this browser that is on show looks again: it may have asked
// the account a moment before this got there. The site's pages do the same.
var HIST_SAVED_KEY = "cyphers.history.saved.v1"
function histSyncTell() {
	try { localStorage.setItem(HIST_SAVED_KEY, String(Math.random())) } catch (e) { /* it looks when it is looked at */ }
}

// One round with the account: a clear it has not heard of, then what was
// changed elsewhere, then what was changed here. Gives back what to tell the
// member of phrases that were not saved.
async function histSyncRound(client, uid, counts) {
	var left = histSyncSent
	await left
	if (!counts()) return ""
	await histSyncClearAccount(client, uid)
	histSyncOwed = false
	histSyncAskedAt = Date.now()
	var rows = (await histSyncAsKnown(client, uid)) ? null : await histSyncRead(client, uid, [])
	if (!counts()) return ""
	// the page was hidden meanwhile and sent something: this answer may be from before that got there
	if (left !== histSyncSent) return histSyncRound(client, uid, counts)
	histClearHeard(uid)
	if (rows !== null) histSyncTake(rows)

	// now it is known what the account has, and only what goes there next is in doubt
	var list = histSyncSnapshot()
	var entered = histSyncNew(list, histSyncUnsure)
	var change = histSyncChange(histSyncRows, list)
	var put = histSyncToSend(change, entered)
	histSyncUnsure.clear()
	histSyncWrote = 0
	histSyncSentHash = null
	histSyncLastHash = histHash(list)
	if (change.out.length + put.length > 0) {
		histSyncSaving = true
		await histSyncSend(client, uid, change.out, put, entered)
	}
	if (histSyncToSend(change, new Set()).length === change.put.length) return ""
	return list.length > HIST_SYNC_MAX ? "History too large to sync — export or reduce below 2,000" : "A phrase that is too long is not saved"
}

// Saves what is not in the account yet, or looks there if that is due.
function histSyncSave() {
	var client = getAuthClient()
	if (client === null || authUser === null || !histSyncLoaded || histSyncOwner !== authUser.id) return Promise.resolve(false)
	if (histSyncUnderWay !== null) { histSyncPending = true; return histSyncUnderWay }

	histObserveClear()
	var uid = authUser.id
	var serial = histLoadSerial
	var version = histClearVersion
	var hash = histHash(histSyncSnapshot())
	var changed = hash !== histSyncLastHash
	var saves = changed || histSyncUnsure.size > 0
	if (!saves && !histSyncOwed) { histSyncResetRetry(); return Promise.resolve(true) }
	if (!histSyncRetryAllowed(hash)) return Promise.resolve(false)

	histSyncSaving = saves
	if (changed) histSyncSetStatus("Saving…", "busy")
	// whether the round still counts: the member has not logged out, and nothing was cleared since, here or in another tab
	var counts = function () {
		if (!authUser || authUser.id !== uid || serial !== histLoadSerial) return false
		histObserveClear()
		return version === histClearVersion
	}

	histSyncUnderWay = histLocked(uid, function () { return histSyncRound(client, uid, counts) })
		.then(function (left) {
			if (!counts()) return false
			histSyncResetRetry()
			histSyncSetStatus(left || (changed ? "Saved" : "Synced"), left ? "warn" : "ok")
			if (changed && !left) setTimeout(function () {
				if (histHash(histSyncSnapshot()) === histSyncLastHash) histSyncSetStatus("Synced", "ok")
			}, 1200)
			return true
		})
		.catch(function (err) {
			if (!counts()) return false
			histSyncOwed = true // some of it may have got there all the same
			var paused = histSyncRecordFailure(hash)
			histSyncSetStatus(!histSyncSaving ? "Sync unavailable" : paused ? "Not saved — sync paused" : "Not saved — retrying", "warn")
			console.warn("history sync save failed:", err.message || err)
			return false
		})
		.then(function (saved) {
			histSyncUnderWay = null
			histSyncSaving = false
			if (!histSyncPending) return saved
			histSyncPending = false
			return histSyncSave()
		})
	return histSyncUnderWay
}

// ---- leaving and coming back --------------------------------------------

// The page is hidden or left, and may not be there in a moment. What was
// changed here goes at once, without waiting for a turn or asking first, in
// requests that outlive the page (authFetch in auth.js). A phrase that was only
// moved is left to the next round, if there is one: it may have been taken out
// elsewhere, and would be in again. Should the page stay, that round makes sure
// of the others too.
var histSyncSent = Promise.resolve()
var histSyncSentHash = null
function histSyncLeave() {
	var client = getAuthClient()
	if (!histSyncEnabled || client === null || authUser === null || histSyncOwner !== authUser.id) return
	histObserveClear()
	var list = histSyncSnapshot()
	var hash = histHash(list)
	if ((hash === histSyncLastHash && histSyncUnsure.size === 0) || hash === histSyncSentHash) return
	var uid = authUser.id
	var entered = histSyncNew(list, histSyncUnsure)
	var change = histSyncChange(histSyncRows, list, entered)
	var out = change.out.filter(function (r) { return r.id })
	var put = histSyncToSend(change, entered).filter(function (r) { return !r.id || entered.has(r.phrase) })
	if (!histSyncLoaded) {
		// entered before the account's list was here: past the end of it, however long it is, and past what an earlier visit sent like this
		var far = Math.min(2e9, Math.max(1e6, Math.floor(Date.now() / 1000 - 1.79e9)))
		put.forEach(function (r) { if (!r.id) r.position += optNewPhrasesGoFirst ? -far : far })
	}
	if (histMarker(uid).charAt(0) === "!") { // cleared: what was still on its way need not get there after the clear, and what was entered since goes once more
		histSyncPutting.abort()
		histSyncPutting = new AbortController()
	}
	histSyncLastHash = null
	histSyncSentHash = hash
	histSyncSent = Promise.allSettled([histSyncSent, histSyncClearAccount(client, uid, true), histSyncSend(client, uid, out, put, entered)]).then(function (all) {
		if (histSyncSentHash === hash && all.some(function (r) { return r.status === "rejected" })) histSyncSentHash = null
	})
}

// Looked at again, or back on the net: a phone or another tab may have changed
// the history meanwhile. A look that finds a round under way, or comes within a
// second of the last question, is made up for by the watcher below.
function histSyncBack() {
	histObserveClear()
	if (!histSyncEnabled || getAuthClient() === null || authUser === null) return
	histSyncResetRetry()
	var since = Math.abs(Date.now() - histSyncAskedAt)
	if (since >= 100) histSyncOwed = true // the browser tells of one look more than once
	if (!histSyncLoaded) {
		if (!histSyncLoading) histSyncLoad()
	} else if (since > 1000) histSyncSave()
}

// ---- change watcher ---------------------------------------------------

var histSyncQuietUntil = 0

// Writes any pending edit immediately, skipping the quiet period.
//
// The tick deliberately waits for typing to stop so a burst of edits becomes
// one write. That is right in the background and wrong the moment something
// wants to read the list back, so anywhere that displays saved phrases calls
// this first and waits for it.
function histSyncFlush() {
	if (!histSyncEnabled || !histSyncLoaded) return Promise.resolve()
	histSyncQuietUntil = 0
	return histSyncSave()
}

// A change in the table that a page open over the calculator tells the account
// itself. Whether that gets through is not known here, so a round looks in a
// moment.
function histSyncToldElsewhere(change) {
	if (!histSyncLoaded) return change()
	var before = histSyncSnapshot()
	var result = change()
	var after = histSyncSnapshot()
	var told = histSyncChange(histSyncRows, histSyncCarry(before, after, histPhrases(histSyncRows), new Map()), new Set())
	histPhrases(told.out.concat(told.put)).forEach(function (p) { histSyncUnsure.set(p, { sent: true }) })
	histSyncRows = told.next
	return result
}

function histSyncTick() {
	if (!histSyncEnabled || typeof sHistory === "undefined") return
	if (!histSyncLoaded) {
		if (!histSyncLoading && histSyncRetryAllowed(histHash(histSyncSnapshot()))) histSyncLoad()
		return
	}
	var hash = histHash(histSyncSnapshot())
	if (hash === histSyncLastHash && histSyncUnsure.size === 0 && !histSyncOwed) return

	// wait for a quiet moment so a burst of edits becomes one write
	var now = Date.now()
	if (hash !== histSyncTick.seen) {
		histSyncTick.seen = hash
		histSyncQuietUntil = now + HIST_SYNC_QUIET_MS
		return
	}
	if (now < histSyncQuietUntil) return
	histSyncSave()
}

function histSyncStart() {
	if (histSyncTimer !== null) return
	histSyncTimer = setInterval(histSyncTick, HIST_SYNC_TICK_MS)
}

function histSyncStop() {
	histLoadSerial++
	histGeneration = ""
	if (histSyncTimer !== null) { clearInterval(histSyncTimer); histSyncTimer = null }
	if (histSyncEnabled) histSyncAway = new Set(histSyncSnapshot())
	histSyncEnabled = false
	histSyncLoaded = false
	histSyncLoading = false
	histSyncLastHash = null
	histSyncPending = false
	histSyncOwed = false
	histSyncQuietUntil = 0
	histSyncTick.seen = null
	histSyncResetRetry()
	histSyncSetStatus("", null)
}

// ---- account actions --------------------------------------------------

// Used by the profile page. Clears the saved copy only; whatever is on screen
// stays there until the user clears it themselves.
function histSyncClearSaved() {
	var client = getAuthClient()
	if (client === null || authUser === null) return Promise.reject(new Error("Not signed in"))
	histClearVersion++ // what is being read or saved at this moment no longer counts
	return client.from("history_entries").delete().eq("user_id", authUser.id)
		.then(function (res) {
			if (res.error) throw res.error
			histSyncRowsCleared()
			histSyncLastHash = histHash([])
			histSyncResetRetry()
			histSyncTell()
			return true
		})
}

function histSyncCount() {
	var client = getAuthClient()
	if (client === null || authUser === null) return Promise.resolve(0)
	return client.from("history_entries")
		.select("id", { count: "exact", head: true })
		.eq("user_id", authUser.id)
		.then(function (res) { return res.error ? 0 : (res.count || 0) })
}

// ---- wiring -----------------------------------------------------------

// Reload timing is never consent to clear local or saved history.
$(document).ready(function () {
	// only the calculator page has a History Table to sync
	if (typeof sHistory === "undefined") return

	onAuthReady(function (user) {
		if (user === null) return
		histSyncEnabled = true
		histSyncLoad().then(histSyncStart)
	})

	// signing in or out mid-session, including from another tab
	var client = getAuthClient()
	if (client !== null) {
		client.auth.onAuthStateChange(function (event) {
			if (event === "SIGNED_IN" && (!histSyncEnabled || (authUser && histSyncOwner !== authUser.id))) {
				histSyncEnabled = true
				histSyncLoad().then(histSyncStart)
			} else if (event === "SIGNED_OUT") {
				histSyncStop()
			}
		})
	}

	window.addEventListener("storage", function (event) {
		if (authUser && event.key === histClearKey(authUser.id)) histObserveClear()
		if (event.key === HIST_SAVED_KEY && !document.hidden) { histSyncOwed = true; histSyncBack() }
	})
	window.addEventListener("pageshow", function (event) {
		if (event.persisted) histSyncBack()
		else histObserveClear()
	})
	window.addEventListener("focus", histSyncBack)
	window.addEventListener("online", histSyncBack)
	document.addEventListener("visibilitychange", function () {
		if (!document.hidden) return histSyncBack()
		histSyncLeave()
		histSyncFlush() // and makes sure of it
	})

	// last chance to flush an edit made moments before leaving; a phone only tells of the second
	window.addEventListener("beforeunload", histSyncLeave)
	window.addEventListener("pagehide", histSyncLeave)
})
