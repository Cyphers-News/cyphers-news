// ======================= Member tour =======================
//
// One tooltip at a time, spotlighting the real button or area (a green
// neon outline plus a box-shadow spread over the rest of the page - see
// .tourSpotlight in auth.css) rather than several literal windows. Short
// independently-startable mini-tours instead of one long one, so finishing
// "Calculator basics" is progress even if the rest never happens.
// Cyphers platform: rewritten for the calculator as it is on the site -
// the menu row, the site's menu and Spine around it, and Options (Presets,
// CSV, Saved, Leaders); the old Social, Chart and Account tabs of the member panel
// are the site's own pages now. Progress is a single row in Supabase
// (member_tour_progress, auth/tour-sync.js), so it follows a member across
// devices, and TOUR_VERSION exists so a future redesign of the app can
// offer the tour again without disturbing anyone who already finished it.

var TOUR_VERSION = 1

// Each step: css selector to spotlight, title/body copy, and an optional
// before() hook that gets whatever needs to be open (the member panel, a
// specific tab, a dropdown) into the right state first. before() may return
// a Promise; the engine waits for it, then waits one more frame for the DOM
// it just changed to actually paint before measuring the target's position.
var TOUR_SECTIONS = {
	calculator: {
		label: "Calculator basics",
		icon: "🧮",
		steps: [
			{
				selector: "#phraseBox",
				title: "⌨️ Type a word or phrase",
				body: "Start here. Type anything, and every cypher you have switched on works out its value as you type.",
				before: function () { closeAllOpenedMenus(); return tourWait(150) }
			},
			{
				selector: "#queryDBbtn",
				title: "🔎 Hit Query to search the database",
				body: "Query checks your current phrase against the whole word/phrase database and lists everything sharing its value.",
				// Hidden (.hideValue) until a real phrase makes it relevant -
				// only remove that class if this step itself is the one that
				// added it, so a button that was already visible for real
				// stays exactly as it was once the step moves on.
				before: function () {
					closeAllOpenedMenus()
					var el = document.getElementById("queryDBbtn")
					if (el !== null && el.classList.contains("hideValue")) {
						el.classList.remove("hideValue")
						el.dataset.tourForced = "1"
					}
					return tourWait(150)
				},
				after: function () {
					var el = document.getElementById("queryDBbtn")
					if (el !== null && el.dataset.tourForced === "1") {
						el.classList.add("hideValue")
						delete el.dataset.tourForced
					}
				}
			},
			{
				selector: "#ciphSearchBox",
				title: "🔤 Search ciphers in the Cyphers tab",
				body: "Open the Cyphers menu and type here to jump straight to a cypher by name instead of scrolling through every category.",
				before: function () { closeAllOpenedMenus(); document.body.classList.add("tourForceDropdown"); return tourWait(150) },
				after: function () { document.body.classList.remove("tourForceDropdown") }
			},
			{
				selector: ".findMatchesTab",
				title: "🧩 Find matches",
				body: "Match searches everything already in your history for phrases sharing a value with your current one. Click the tab, or the green Find Matches in its menu. The same menu holds Numerology mode, New phrases first, Enter as words, and how numbers and letters are counted.",
				before: function () { closeAllOpenedMenus(); return tourWait(150) }
			},
			{
				selector: "#ctxExportMenu",
				title: "🖱️ Right-click anywhere for more options",
				body: "Right-click almost anywhere on the page to open a quick menu - print, export, clear your history, reset settings.",
				// Opened programmatically (same function a real right-click
				// calls) and pinned there with ctxExportTourLock (calc/export.js)
				// so the tour's own Next/Back clicks - which land outside
				// #ctxExportMenu, same as a normal click-away - do not close it
				// out from under the spotlight before the user has seen it.
				before: function () {
					closeAllOpenedMenus()
					return tourWait(150).then(function () {
						if (typeof showExportContextMenu === "function") {
							// showExportContextMenu positions in document (page)
							// coordinates, same as a real right-click's pageX/pageY -
							// has to include scroll offset, not just viewport centre.
							var cx = window.scrollX + Math.max(20, window.innerWidth / 2 - 90)
							var cy = window.scrollY + Math.max(20, window.innerHeight / 2 - 70)
							showExportContextMenu(cx, cy)
							ctxExportTourLock = true
						}
						return tourWait(150)
					})
				},
				after: function () {
					ctxExportTourLock = false
					if (typeof closeExportContextMenu === "function") closeExportContextMenu()
				}
			}
		]
	},
	menus: {
		label: "The menu row",
		icon: "🗂️",
		steps: [
			{
				selector: "#featuresTab",
				title: "📅 Features: Date Calc",
				body: "Date Calc counts the years, months, weeks and days between two dates, every way they can be said.",
				before: function () { closeAllOpenedMenus(); return tourWait(150) }
			},
			{
				selector: "#exportTab",
				title: "📤 Export",
				body: "Print the chart, the table or a card as a picture, make a GIF or a video, and bring files in or take your history out. Picture size, on top, sets how sharp every picture is.",
				before: function () { closeAllOpenedMenus(); return tourWait(150) }
			},
			{
				selector: "#shareResultBtn",
				title: "🎞️ Share",
				body: "Your history table in motion, as a GIF or a video, or a card made to post.",
				before: function () { closeAllOpenedMenus(); return tourWait(150) }
			},
			{
				selector: ".histSelectModeBtn",
				title: "🗑️ Delete phrases",
				body: "Top left: pick the phrases to take out of the history table.",
				before: function () { closeAllOpenedMenus(); return tourWait(150) }
			},
			{
				selector: "#aboutTab",
				title: "ℹ️ About",
				body: "Help first: the Quickstart, how every cypher works, this tour and Contact Us. Under them, click a section to open it: co-founder sites, where to follow us, GitHub and other calculators.",
				before: function () { closeAllOpenedMenus(); return tourWait(150) }
			}
		]
	},
	site: {
		label: "The site around it",
		icon: "🧭",
		steps: [
			{
				selector: ".calcTopBarTab",
				title: "🧭 The site menu",
				body: "Rest the pointer on the top edge, or press this tab, and the site's menu drops down: the starterpacks (Decoder, Legion, Mystic, CCRU, Encoder, Researcher), the Log, your saved phrases and numbers, Sync, Chat, the calendar and your account. A page you pick drops down over the calculator, so your work stays where it is. The Master Decoder game lives in Researcher.",
				before: function () { closeAllOpenedMenus(); return tourWait(150) }
			},
			{
				selector: "#spineArrow",
				title: "🗂️ Every page",
				body: "The arrow opens the list of every page on Cyphers, pack by pack.",
				before: function () { closeAllOpenedMenus(); return tourWait(150) }
			},
			{
				selector: 'button[aria-label="Social"]',
				title: "💬 Social",
				body: "Your messages, who is on now and what is new, in a panel on the right. Chat and Sync are a press away from it.",
				when: tourSignedIn,
				before: function () { closeAllOpenedMenus(); return tourWait(150) }
			}
		]
	},
	member: {
		label: "Your Options",
		icon: "👤",
		steps: [
			{
				selector: "#memberOptionsTab",
				title: "⚙️ Options",
				body: "Your Presets, CSV files and Saved phrases, and the Leaders board. Pick one and the member panel opens here, on that tab.",
				before: function () { return tourCloseProfileMenu() }
			},
			{
				selector: "#profileTabPresets",
				title: "✅ Presets",
				body: "Whole calculator setups - which cyphers are switched on, colours, everything - saved so you can jump straight back to them later.",
				before: function () { return tourOpenPanelTab("presets") }
			},
			{
				selector: "#profileTabCsv",
				title: "📄 CSV",
				body: "Your saved CSV files: phrase lists to load back into the calculator whenever you like.",
				before: function () { return tourOpenPanelTab("csv") }
			},
			{
				selector: "#profileTabEntries",
				title: "💾 Saved",
				body: "Every phrase you save lands here, privately, until you choose to publish one to the Log.",
				before: function () { return tourOpenPanelTab("entries") }
			},
			{
				selector: "#profileTabLeaderboard",
				title: "🏆 Leaders",
				body: "The phrases members have published, ranked, and who published them. Publish one of yours from Saved.",
				before: function () { return tourOpenPanelTab("leaderboard") },
				after: function () { tourCloseProfileMenu() }
			}
		]
	}
}

// ---- small async helpers -------------------------------------------------

function tourWait(ms) { return new Promise(function (r) { setTimeout(r, ms) }) }

function tourOpenPanelTab(tabId) {
	if (typeof authUser === "undefined" || authUser === null) return Promise.resolve(null)
	if (!profileMenuOpened) toggleProfileMenu()
	return tourWait(150).then(function () {
		if (typeof profileSetTab === "function") profileSetTab(tabId)
		return tourWait(200)
	})
}

// A step only for a signed-in member (the Social panel): skipped at once for
// anyone else, rather than waiting for a button that is not there.
function tourSignedIn() { return typeof authUser !== "undefined" && authUser !== null }

function tourCloseProfileMenu() {
	if (profileMenuOpened) toggleProfileMenu()
	return tourWait(150)
}

// ---- state ----------------------------------------------------------------

var tourActiveSection = null
var tourStepIndex = 0
var tourProgress = null   // cached member_tour_progress row (auth/tour-sync.js shape)
var tourStepRunning = false

function tourInit(user) {
	if (!user) return
	tourProgressGet().then(function (p) {
		tourProgress = p
		if (!p.prompted || p.tour_version < TOUR_VERSION) tourShowWelcome()
	})
}

$(document).ready(function () {
	if (typeof onAuthReady === "function") onAuthReady(tourInit)
})

// ---- welcome modal ----------------------------------------------------

function tourShowWelcome() {
	if (document.getElementById("tourWelcome") !== null) return
	var o = '<div class="tourOverlayBg" id="tourWelcomeBg" onclick="tourDismissWelcome(false)"></div>'
	o += '<div class="tourWelcome" id="tourWelcome" role="dialog" aria-label="Welcome to Cyphers">'
	o += '<div class="tourWelcomeTitle">Welcome to Cyphers 💚</div>'
	o += '<div class="tourWelcomeBody">Want a quick tour of your new features?</div>'
	o += '<div class="tourWelcomeBtns">'
	o += '<button class="intBtn3 tourBtnPrimary" onclick="tourDismissWelcome(true)">Start tour</button>'
	o += '<button class="intBtn3" onclick="tourDismissWelcome(false)">Maybe later</button>'
	o += '</div></div>'
	var host = document.createElement("div")
	host.id = "tourWelcomeHost"
	host.innerHTML = o
	document.body.appendChild(host)
}

function tourDismissWelcome(startNow) {
	var host = document.getElementById("tourWelcomeHost")
	if (host !== null) host.remove()
	tourProgressSave({ prompted: true, tour_version: TOUR_VERSION }).then(function (saved) { if (saved) tourProgress = saved })
	if (startNow) tourOpenPicker()
}

// ---- the picker (one button per section) - also what "Guided Tour" under
// About → Cyphers (Info) opens, regardless of what tourProgress says ------

function tourOpenPicker() {
	if (document.getElementById("tourPicker") !== null) return
	var host = document.createElement("div")
	host.id = "tourPickerHost"
	host.innerHTML = tourPickerHtml()
	document.body.appendChild(host)
}

function tourPickerHtml() {
	var done = (tourProgress && tourProgress.sections_done) || []
	var o = '<div class="tourOverlayBg" onclick="tourClosePicker()"></div>'
	o += '<div class="tourWelcome tourPicker" id="tourPicker" role="dialog" aria-label="Guided tour">'
	o += '<div class="tourWelcomeTitle">Guided tour</div>'
	var signedIn = (typeof authUser !== "undefined" && authUser !== null)
	var count = Object.keys(TOUR_SECTIONS).filter(function (key) { return key !== "member" || signedIn }).length
	var words = ["", "One short section", "Two short sections", "Three short sections", "Four short sections"]
	o += '<div class="tourWelcomeBody">' + (words[count] || count + " short sections") + '. Do them in any order, one at a time.</div>'
	o += '<div class="tourSectionList">'
	Object.keys(TOUR_SECTIONS).forEach(function (key) {
		// "Your member area" needs a signed-in member for every one of its
		// steps - showing it disabled would just invite a click that goes
		// nowhere, so it is left out of the list entirely instead.
		if (key === "member" && !signedIn) return
		var sec = TOUR_SECTIONS[key]
		var isDone = done.indexOf(key) > -1
		o += '<button class="tourSectionBtn' + (isDone ? ' tourSectionDone' : '') + '" onclick="tourClosePicker();tourStartSection(&quot;' + key + '&quot;)">'
		o += '<span class="tourSectionIcon">' + sec.icon + '</span>'
		o += '<span class="tourSectionBody"><span class="tourSectionLabel">' + sec.label + '</span>'
		var n = sec.steps.filter(function (s) { return !s.when || s.when() }).length
		o += '<span class="tourSectionSteps">' + n + ' steps</span></span>'
		o += '<span class="tourSectionTick">' + (isDone ? '✓' : '') + '</span>'
		o += '</button>'
	})
	o += '</div>'
	o += '<div class="tourWelcomeBtns"><button class="intBtn3" onclick="tourClosePicker()">Close</button></div>'
	o += '</div>'
	return o
}

function tourClosePicker() {
	var host = document.getElementById("tourPickerHost")
	if (host !== null) host.remove()
}

// Callable from About → Cyphers (Info) any time - ignores prior completion
// on purpose, since "restart" means restart.
function tourRestart() { tourOpenPicker() }

// ---- running a section --------------------------------------------------

function tourStartSection(key) {
	if (!TOUR_SECTIONS[key]) return
	tourActiveSection = key
	tourStepIndex = 0
	tourRunStep()
}

function tourCurrentStep() {
	if (tourActiveSection === null) return null
	var sec = TOUR_SECTIONS[tourActiveSection]
	if (!sec || tourStepIndex >= sec.steps.length) return null
	return sec.steps[tourStepIndex]
}

// The step a before()/after() pair is currently open for - deliberately not
// the same thing as tourCurrentStep() (which follows tourStepIndex and can
// already point at the *next* step by the time cleanup runs). Tracking this
// separately is what stops a step's own before() being undone by its own
// after() a moment later, which is what happened when both read
// tourCurrentStep() and tourStepIndex had already moved on.
var tourOpenStep = null

// Polls rather than trusting a fixed delay after before() resolves - a step
// that opens the member panel is often waiting on a network round trip
// (renderProfileFriends's own badge/unread fetch) on top of whatever
// before() itself already waited for, and a flat timeout that is long
// enough on a fast connection is exactly the one that is not on a slow one.
function tourWaitForSelector(selector, timeoutMs) {
	var start = Date.now()
	return new Promise(function (resolve) {
		(function poll() {
			var el = document.querySelector(selector)
			if (el !== null || Date.now() - start > timeoutMs) { resolve(el); return }
			setTimeout(poll, 100)
		})()
	})
}

function tourRunStep() {
	tourClearVisuals()
	var step = tourCurrentStep()
	if (step === null) { tourFinishSection(); return }
	if (step.when && !step.when()) { tourStepIndex++; tourRunStep(); return }
	tourStepRunning = true
	var pre = step.before ? step.before() : null
	Promise.resolve(pre).then(function () {
		return tourWaitForSelector(step.selector, 4000)
	}).then(function (el) {
		tourStepRunning = false
		if (el === null) { tourNext(); return } // the real page moved on without this element - skip rather than get stuck
		el.scrollIntoView({ block: "center", behavior: "smooth" })
		tourWait(250).then(function () { tourShowSpotlight(el, step) })
	})
}

function tourShowSpotlight(el, step) {
	tourClearVisuals()
	tourOpenStep = step
	el.classList.add("tourSpotlight")
	tourRenderTooltip(el, step)
	window.addEventListener("resize", tourRepositionTooltip)
}

// Visual cleanup only - removing the spotlight, tooltip and scrim never has
// a side effect of its own. A step's after() is invoked once, explicitly,
// by whichever of tourNext/tourBack/tourExit/tourFinishSection is leaving it.
function tourClearVisuals() {
	var lit = document.querySelectorAll(".tourSpotlight")
	for (var i = 0; i < lit.length; i++) lit[i].classList.remove("tourSpotlight")
	var tip = document.getElementById("tourTooltip")
	if (tip !== null) tip.remove()
	var scrim = document.getElementById("tourScrim")
	if (scrim !== null) scrim.remove()
	window.removeEventListener("resize", tourRepositionTooltip)
}

// Runs (once) and clears whichever step's before() is currently in effect -
// call this before moving tourStepIndex anywhere, or before leaving the
// tour altogether, so a before() that changed something (opened a menu,
// forced a dropdown) always gets its matching after() exactly once.
function tourCloseOpenStep() {
	tourClearVisuals()
	if (tourOpenStep !== null && tourOpenStep.after) tourOpenStep.after()
	tourOpenStep = null
}

function tourRenderTooltip(el, step) {
	var sec = TOUR_SECTIONS[tourActiveSection]
	var scrim = document.createElement("div")
	scrim.id = "tourScrim"
	scrim.className = "tourScrim"
	document.body.appendChild(scrim)

	// The card in the Spine's style: dark glass with a lime
	// light, the section and step in mono with a progress bar under them, one
	// emoji on the title, and a light that follows the pointer across it.
	var tip = document.createElement("div")
	tip.id = "tourTooltip"
	tip.className = "tourTooltip tourLit"
	tip.setAttribute("role", "dialog")
	tip.setAttribute("aria-label", "Guided tour")
	var total = sec.steps.length
	var o = '<button type="button" class="tourX" onclick="tourExit()" aria-label="Exit the tour" title="Exit the tour">&#215;</button>'
	o += '<div class="tourTooltipStep"><span class="tourDot" aria-hidden="true"></span>' + authEsc(sec.label) + ' &middot; ' + (tourStepIndex + 1) + ' of ' + total + '</div>'
	o += '<div class="tourBar" aria-hidden="true">'
	for (var i = 0; i < total; i++) o += '<i' + (i <= tourStepIndex ? ' class="tourBarOn"' : '') + '></i>'
	o += '</div>'
	o += '<div class="tourTooltipTitle">' + authEsc(step.title) + '</div>'
	o += '<div class="tourTooltipBody">' + authEsc(step.body) + '</div>'
	o += '<div class="tourTooltipBtns">'
	if (tourStepIndex > 0) o += '<button type="button" class="tourGhost" onclick="tourBack()">Back</button>'
	o += '<button type="button" class="tourSkip" onclick="tourSkipStep()">Skip</button>'
	o += '<button type="button" class="tourNextBtn tourLit" onclick="tourNext()">' + (tourStepIndex + 1 === total ? 'Finish' : 'Next') + '</button>'
	o += '</div>'
	tip.innerHTML = o
	document.body.appendChild(tip)
	tourLightFollow(tip)
	var next = tip.querySelector(".tourNextBtn")
	if (next !== null) tourLightFollow(next)
	tourPositionTooltip(el, tip)
}

// the Spine's light: --mx/--my follow the pointer on the card (auth.css
// .tourLit); with no pointer it simply never shows
function tourLightFollow(el) {
	el.addEventListener("pointermove", function (e) {
		var r = el.getBoundingClientRect()
		el.style.setProperty("--mx", (e.clientX - r.left) + "px")
		el.style.setProperty("--my", (e.clientY - r.top) + "px")
	})
}

function tourPositionTooltip(el, tip) {
	var r = el.getBoundingClientRect()
	var narrow = window.innerWidth < 620
	if (narrow) {
		tip.classList.add("tourTooltipSheet")
		tip.style.top = ""; tip.style.left = ""
		return
	}
	tip.classList.remove("tourTooltipSheet")
	var tw = tip.offsetWidth || 300, th = tip.offsetHeight || 140
	var top = r.bottom + 14
	if (top + th > window.innerHeight - 10) top = Math.max(10, r.top - th - 14)
	var left = Math.min(Math.max(10, r.left), window.innerWidth - tw - 10)
	tip.style.top = top + "px"
	tip.style.left = left + "px"
}

function tourRepositionTooltip() {
	var el = document.querySelector(".tourSpotlight")
	var tip = document.getElementById("tourTooltip")
	if (el !== null && tip !== null) tourPositionTooltip(el, tip)
}

function tourNext() {
	if (tourStepRunning) return
	tourCloseOpenStep()
	tourStepIndex++
	tourRunStep()
}

function tourBack() {
	if (tourStepRunning || tourStepIndex === 0) return
	var steps = TOUR_SECTIONS[tourActiveSection].steps
	var i = tourStepIndex - 1
	// past any step that does not apply, which would only send it forward again
	while (i > 0 && steps[i].when && !steps[i].when()) i--
	tourCloseOpenStep()
	tourStepIndex = i
	tourRunStep()
}

function tourSkipStep() { tourNext() }

function tourExit() {
	tourCloseOpenStep()
	tourActiveSection = null
	tourStepIndex = 0
}

function tourFinishSection() {
	tourCloseOpenStep()
	var key = tourActiveSection
	tourActiveSection = null
	tourStepIndex = 0
	if (key === null) return
	var done = ((tourProgress && tourProgress.sections_done) || []).slice()
	if (done.indexOf(key) === -1) done.push(key)
	tourProgress = tourProgress || tourDefaultProgress()
	tourProgress.sections_done = done
	tourProgressSave({ sections_done: done })
	if (typeof displayCalcNotification === "function") {
		displayCalcNotification(TOUR_SECTIONS[key].label + " done. Restart it any time from About → Guided Tour.", 3200)
	}
}
