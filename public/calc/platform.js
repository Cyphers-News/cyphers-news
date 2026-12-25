// Cyphers platform. The last script on the page: what index.html's inline
// scripts did on DOMContentLoaded, in the same order, plus the hand-off of a
// phrase from another page of the site, and what the site's top bar over the
// calculator needs from it.
(function () {
	// index.html <head>: colour on first paint, loader fade once everything is in
	window.onpaint = function () {
		updateInterfaceColor(true)
	}
	function hideLoader() { $("#loader").delay(287).fadeOut("fast") }
	if (document.readyState === "complete") hideLoader()
	else $(window).on("load", hideLoader)

	// The site's top bar drops down over the calculator from the top edge
	// (src/components/CalcTopBar.tsx) and carries what the menu row used to:
	// the menu arrow (the site's Spine), the six realms and their pages, the
	// bubble and the bell, the rain and the account. The page runs one sign-in, the
	// calculator's, so the bar gets from here what it shows, each time it
	// changes: the unread counts, the member (or nobody), and the state of the
	// calculator's code rain, which the bar's rain switch drives.

	// CalcTopBar shares the site's unread count store, including social notices.
	// The member, once the calculator's sign-in has settled (until then the bar
	// leaves the space empty rather than say Log in to a member), and again
	// each time the calculator redraws its own account area: a sign-in, a sign-
	// out, a new name or avatar.
	var authSettled = typeof onAuthReady !== "function"
	function handAuth() {
		if (!authSettled) return
		var signedIn = typeof authUser !== "undefined" && authUser !== null
		window.__cyphersCalcAuth = {
			signedIn: signedIn,
			name: signedIn && typeof authDisplayName === "function" ? String(authDisplayName()) : "",
			avatar: signedIn && typeof authAvatarUrl === "function" ? (authAvatarUrl() || null) : null
		}
		window.dispatchEvent(new Event("cyphers:calc-auth"))
	}
	if (typeof renderAuthNav === "function") {
		var drawAuthNav = renderAuthNav
		window.renderAuthNav = function () {
			var r = drawAuthNav.apply(this, arguments)
			handAuth()
			return r
		}
	}
	if (typeof onAuthReady === "function") onAuthReady(function () { authSettled = true; handAuth() })
	handAuth()

	// The code rain: every way the calculator changes it ends in one of these,
	// so each says so once it has run (the bar's switch and panel call the
	// same functions).
	var RAIN_CHANGES = ["updateCodeRainToggleBtn", "coderainSetDensity", "coderainSetSpeed", "coderainSetHue", "coderainSetColorFromPicker", "coderainSetFollow", "coderainDropFollow", "coderainResetIntensity"]
	function rainChanged() { window.dispatchEvent(new Event("cyphers:calc-rain")) }
	RAIN_CHANGES.forEach(function (name) {
		var fn = window[name]
		if (typeof fn !== "function") return
		window[name] = function () {
			var r = fn.apply(this, arguments)
			rainChanged()
			return r
		}
	})

	// index.html <body>: the calculator itself
	initCalc(true)
	rainChanged()

	// A member without a username yet chooses one on the site's welcome page,
	// then comes back here. (The original sent new members to its profile
	// page for this.)
	if (typeof onAuthReady === "function") {
		onAuthReady(function (user) {
			if (user === null || !authProfile) return
			if (authProfile.username) return
			window.location.replace("/welcome?next=%2F")
		})
	}

	// the phrase database, loaded in the background
	var dbDone = false
	loadFileAsync("db.txt", function (database) {
		if (database !== null) importFileAction(database, true)
		dbDone = true
	})

	// A phrase another page handed over: /?phrase=... goes into the box and
	// the table, and the address is tidied so a reload does not add it twice.
	// An address carries one phrase only. Several at once (the Index's picks)
	// come from this site's own pages through this tab's sessionStorage
	// (src/lib/calculator.ts, /?handoff=1), so a link from anywhere else
	// cannot fill a member's history, which syncs. Each goes through the box
	// and into the table in turn.
	var handedAll = []
	var fromAddress = new URLSearchParams(window.location.search).get("phrase")
	if (fromAddress !== null && fromAddress.trim() !== "") handedAll.push(fromAddress)
	try {
		var handoff = JSON.parse(window.sessionStorage.getItem("cyphers.calc.handoff") || "null")
		window.sessionStorage.removeItem("cyphers.calc.handoff")
		if (handoff !== null && Array.isArray(handoff.phrases) && Date.now() - handoff.at < 60000) {
			handedAll = handoff.phrases.filter(function (x) { return typeof x === "string" && x.trim() !== "" }).slice(0, 50)
		}
	} catch (e) {}
	var handed = handedAll.length > 0 ? handedAll[0] : null
	// Phrases from a page of the site open in the panel that drops down over
	// this one (src/components/CalcTopBar.tsx, through src/lib/calculator.ts):
	// each goes through the box and into the table, as a hand-off does, with
	// no reload. Only this site's own pages can reach it (same origin).
	function takePhrases(list) {
		var box = document.getElementById("phraseBox")
		if (box === null) return
		for (var hi = 0; hi < list.length; hi++) {
			box.value = list[hi]
			box.dispatchEvent(new Event("input"))
			if (typeof phraseBoxKeypress === "function") phraseBoxKeypress(13)
		}
	}
	window.cyphersTakePhrases = function (list) {
		if (!Array.isArray(list)) return
		takePhrases(list.filter(function (x) { return typeof x === "string" && x.trim() !== "" }).slice(0, 50))
	}
	// A tool another page asked for (/?open=datecalc, ciphers or
	// masterdecoder) is opened once the page is ready, further down.
	var opened = new URLSearchParams(window.location.search).get("open")
	if (handed) {
		takePhrases(handedAll)
		window.history.replaceState(null, "", window.location.pathname)
		// A member's history and settings, and the phrase database, arrive a
		// moment later, and each draws the page afresh with nothing on show. So
		// once they are in (or after eight seconds) the phrase is shown again,
		// unless something has been typed or opened meanwhile.
		var handedAt = Date.now()
		var used = false
		var inUse = function (e) { if (e.isTrusted) used = true }
		document.addEventListener("keydown", inUse, true)
		document.addEventListener("pointerdown", inUse, true)
		var showHanded = function () {
			if (used || authUser === null) return
			var settled = dbDone && typeof histSyncLoaded !== "undefined" && histSyncLoaded && typeof wsSyncLoaded !== "undefined" && wsSyncLoaded
			if (!settled && Date.now() - handedAt < 8000) { setTimeout(showHanded, 100); return }
			if (document.getElementById("phraseBox").value !== "") return
			// several: the others go in front of the last one again, without drawing the whole table for each
			var add = optNewPhrasesGoFirst ? addPhraseToHistoryUnshift : addPhraseToHistory
			handedAll.slice(0, -1).forEach(function (p) { add(p.trim(), false) })
			takePhrases(handedAll.slice(-1))
		}
		if (typeof onAuthReady === "function") onAuthReady(function (user) { if (user !== null) showHanded() })
	}

	// now the $(document).ready handlers, see platform-hold.js
	jQuery.holdReady(false)

	// The tool another page asked for. The database import above, and a
	// member's workspace restore, each run initCalc again, which closes
	// every menu, so the tool is opened once both are done (or have had
	// five seconds). The address is tidied so a reload does not open it.
	var OPENERS = { datecalc: "toggleDateCalcMenu", ciphers: "toggleEditCiphersMenu", masterdecoder: "toggleMasterDecoderMenu" }
	// the same tools, opened in place by the site's own menus over this page
	// (the Researcher pack's Master Decoder): true when one was opened
	window.cyphersOpenTool = function (name) {
		if (!Object.prototype.hasOwnProperty.call(OPENERS, name)) return false
		var fn = window[OPENERS[name]]
		if (typeof fn !== "function") return false
		if (name === "masterdecoder" && typeof masterDecoderMenuOpened !== "undefined" && masterDecoderMenuOpened) return true
		fn()
		var area = name === "masterdecoder" ? document.getElementById("masterDecoderMenuArea") : null
		if (area !== null) area.scrollIntoView({ block: "nearest", behavior: "smooth" })
		return true
	}
	if (opened && Object.prototype.hasOwnProperty.call(OPENERS, opened)) {
		window.history.replaceState(null, "", window.location.pathname)
		var authKnown = typeof onAuthReady !== "function"
		var member = false
		if (!authKnown) onAuthReady(function (user) { authKnown = true; member = user !== null })
		var askedAt = Date.now()
		var openAsked = function () {
			var settled = dbDone && authKnown && (!member || (typeof wsSyncLoaded !== "undefined" && wsSyncLoaded))
			if (!settled && Date.now() - askedAt < 5000) { setTimeout(openAsked, 150); return }
			var fn = window[OPENERS[opened]]
			if (typeof fn === "function") fn()
			// a cypher sent from the Cryptogram page fills the editor in (edit-ciphers.js)
			if (opened === "ciphers" && typeof ecTakeSent === "function") ecTakeSent()
		}
		setTimeout(openAsked, 150)
	}
})()

// The bridge to the rest of the site: which cyphers are on here, and the last
// phrase entered, under cyphers.calc.bridge.v1, which every other page reads
// (src/components/calc/store.ts) so it uses the same ones. Each half carries
// the time it changed here; a page applies it only when it is newer than its
// own last change. Nothing about the calculator's look or behaviour changes:
// Enter is wrapped to note the phrase it takes (the box is cleared after),
// updateTables to note a cypher turned on or off at once, and a light check
// every two seconds catches the other ways the set changes (a preset, the
// member's settings arriving). A failure here never reaches the calculator.
// (The leading semicolon keeps this from being read as a call on the block
// above, in a file written without semicolons.)
;(function () {
	var BRIDGE = "cyphers.calc.bridge.v1"
	function read() {
		try { return JSON.parse(window.localStorage.getItem(BRIDGE) || "null") || {} } catch (e) { return {} }
	}
	var start = read()
	var lastSet = Array.isArray(start.enabled) ? start.enabled.join("|") : null
	function enabledNames() {
		var names = []
		if (typeof cipherList === "undefined") return names
		for (var i = 0; i < cipherList.length; i++) if (cipherList[i] && cipherList[i].enabled) names.push(cipherList[i].cipherName)
		return names
	}
	function write(patch) {
		try {
			var b = read()
			for (var k in patch) b[k] = patch[k]
			window.localStorage.setItem(BRIDGE, JSON.stringify(b))
			window.dispatchEvent(new Event("cyphers:calc-bridge"))
		} catch (e) { /* storage blocked: the other pages keep their own */ }
	}
	function noteSet() {
		try {
			var names = enabledNames()
			if (names.length === 0) return // still starting up
			var joined = names.join("|")
			if (joined === lastSet) return
			lastSet = joined
			write({ enabled: names, enabledAt: Date.now() })
		} catch (e) {}
	}
	if (typeof updateTables === "function") {
		var tables = updateTables
		window.updateTables = function () {
			var out = tables.apply(this, arguments)
			noteSet()
			return out
		}
	}
	if (typeof phraseBoxKeypress === "function") {
		var keypress = phraseBoxKeypress
		window.phraseBoxKeypress = function (key) {
			var phrase = ""
			try {
				var box = document.getElementById("phraseBox")
				if (key === 13 && box) phrase = String(box.value).trim().slice(0, 500)
			} catch (e) {}
			var out = keypress.apply(this, arguments)
			if (phrase !== "") write({ phrase: phrase, phraseAt: Date.now() })
			return out
		}
	}
	// give the calculator a moment to settle (its database, a member's settings), then keep watching
	setTimeout(function () {
		noteSet()
		setInterval(noteSet, 2000)
	}, 1500)
})()

// A visitor's calculator settings keep themselves. Save, Load and Reset left
// the Export menu (16 Dec 2026): a member's settings already follow them
// through workspace-sync.js, but a visitor who is not signed in had only Save
// to keep theirs. So whatever a signed-out visitor changes - cyphers on or
// off, colours, custom cyphers, options - is written a few seconds after it
// stops changing to userCalcSettings, the slot Save filled, and initCalc
// restores it on the next visit exactly as it did after Save. A visit that
// changes nothing writes nothing. Same rhythm as the members' sync.
;(function () {
	if (typeof exportCiphersDB !== "function" || typeof onAuthReady !== "function") return
	var TICK_MS = 4000, QUIET_MS = 2500
	var baseline = null, seen = null, quietUntil = 0
	function current() {
		try { return exportCiphersDB(true) } catch (e) { return null }
	}
	function tick() {
		// members: workspace-sync.js keeps theirs in their account
		if (typeof authUser === "undefined" || authUser !== null) { baseline = null; seen = null; return }
		var s = current()
		if (typeof s !== "string" || s === "") return
		if (baseline === null) { baseline = s; return } // what this visit started with
		if (s === baseline) return
		var now = Date.now()
		if (s !== seen) { seen = s; quietUntil = now + QUIET_MS; return }
		if (now < quietUntil) return
		try {
			window.localStorage.setItem("userCalcSettings", s)
			baseline = s
		} catch (e) {}
	}
	onAuthReady(function () {
		setTimeout(function () {
			tick()
			setInterval(tick, TICK_MS)
		}, 1500)
	})
})()
