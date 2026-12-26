// ============================== Init ==============================

var compactViewportWidth = 911 // viewport width threshold
var mobileUserAgent = navigator.userAgent.match('Mobile')

var cipherList = [] // list of all available ciphers
var cipherListSaved = [] // copy of all initially available ciphers
var defaultCipherArray = [] // default ciphers
var defaultCipherArraySaved = [] // copy of default ciphers
var cCat = []; // list of all available cipher categories

// Layout
var colorMenuColumns = ($(window).width() < 1600) ? 2 : 4 // number of columns inside Color Menu
var encodingMenuColumns = 4 // number of columns inside Encoding menu
var enabledCiphColumns = 4 // number of columns for enabled ciphers table (for phrase)
var optForceTwoColumnLayout = false // force 2 cipher columns
var optColoredCiphers = true // use colored ciphers

var colorControlsMenuOpened = false // color controls menu state
var editCiphersMenuOpened = false // edit ciphers menu state
var dateCalcMenuOpened = false // date calculator menu state
var encodingMenuOpened = false // encoding menu state

var enabledCiphCount = 0 // number of enabled ciphers
var optShowExtraCiphers = true // enable extra ciphers

// Cipher colors
var origColors = [] // preserve original cipher colors
var chkboxColors = [] // individual cipher color modifiers
var globColors = [] // global color modifiers

var sHistory = [] // user search history (history table)
var optPhraseLimit = 5 // word limit for the explicit Enter As Words action

// History curation is deliberately a mode rather than permanent table chrome.
// The Set is keyed by exact phrase text, not row position: Find Matches can
// reorder the rendered rows, filters can replace sHistory with a projection,
// and account storage is unique by phrase. An index would become the wrong
// phrase after the first redraw; exact text is the domain identity here.
var histSelectionMode = false
var histSelectedPhrases = new Set()

var compactHistoryTable = false // compact mode - vertical cipher names
var optNewPhrasesGoFirst = false // new phrases are inserted at the beginning of history table
var optCompactCiphCount = 8 // compact mode threshold
var optLoadUserHistCiphers = true // load ciphers when CSV file is imported

var optMatrixCodeRain = true // code rain
// off by default: the rain stays the recognisable default green until the
// user turns this on (or picks a colour) themselves - it used to default on,
// which meant the first cipher the calculator auto-selected (before the user
// had chosen anything) silently overrode the rain colour on every fresh load
var optCoderainFollowCipher = false
var optHistTableCaption = "" // caption shown in the History Table corner cell, used in exports
var optNumerologyMode = false // show each value reduced to its digital root

var optShowOnlyMatching = false // set opacity of nonmatching values to zero

var optNumCalcMethod = 2 // 0 - "Off", 1 - "Full", 2 - "Reduced"
var optLetterWordCount = true // show word/letter count
var optCompactBreakdown = true // compact breakdown - "phrase = 67 (English Ordinal)" is not included inside the chart
var optWordBreakdown = true // word breakdown
var optShowCipherChart = true // cipher breakdown chart

var optGemSubstitutionMode = true // simple substitution of characters with correspondent values
var optGemMultCharPos = false // value of each character is multiplied by character index
var optGemMultCharPosReverse = false // value of each character is multiplied by character index in reverse order

var optFiltSameCipherMatch = true // filter shows only phrases that match in the same cipher
var optFiltCrossCipherMatch = false // filter shows only ciphers that have matching values
var alphaHlt = 0.15 // opacity for values that do not match - change value here and in conf_SOM()

var optAllowPhraseComments = true // allow phrase comments, text inside [...] is not evaluated
var liveDatabaseMode = true // live database mode

var dbPageItems = 15 // number of phrases in one section
var dbScrollItems = 1 // used for scrolling

var optGradientCharts = true // gradient fill for breakdown/cipher charts
var optGradientChartsDefault = optGradientCharts

var interfaceHue = 222 // calculator interface color
var interfaceHueDefault = 222 // value for reset, updated on first run of updateInterfaceHue()
var interfaceSat = 1.0 // interface saturation multiplier
var interfaceSatDefault = 1.0
var interfaceLit = 1.0  // interface lightness multiplier
var interfaceLitDefault = 1.0

var fontHue = 0 // font and outline hue
var fontHueDefault = 0 // value for reset, updated on first run of updateFontHue()
var fontSat = 0 // font saturation
var fontSatDefault = 0
var fontLit = 1.0  // font lightness multiplier
var fontLitDefault = 1.0

var coderainHue = 148 // coderain hue - green, the recognisable default
var coderainHueDefault = 148 // value for reset, updated on first run of updateCoderainHue()
var coderainSat = 0.2 // coderain saturation
var coderainSatDefault = 0.2
var coderainLit = 0.19  // coderain lightness
var coderainLitDefault = 0.19
// true once a rain colour has been chosen by hand, which is what lets the page
// background pick up that colour - see coderainApplyBackdrop()
var coderainColorPicked = false

var optImageScale = 1.0 // image scaling factor for screenshots

var calcOptionsArr = [ // used to export/import settings
	"'optNumCalcMethod'+' = '+optNumCalcMethod",
	"'optFiltCrossCipherMatch'+' = '+optFiltCrossCipherMatch",
	"'optFiltSameCipherMatch'+' = '+optFiltSameCipherMatch",
	"'optShowOnlyMatching'+' = '+optShowOnlyMatching",
	"'optNewPhrasesGoFirst'+' = '+optNewPhrasesGoFirst",
	"'optShowExtraCiphers'+' = '+optShowExtraCiphers",
	"'optAllowPhraseComments'+' = '+optAllowPhraseComments",
	"'liveDatabaseMode'+' = '+liveDatabaseMode",
	"'optLetterWordCount'+' = '+optLetterWordCount",
	"'optWordBreakdown'+' = '+optWordBreakdown",
	"'optCompactBreakdown'+' = '+optCompactBreakdown",
	"'optShowCipherChart'+' = '+optShowCipherChart",
	"'optGradientCharts'+' = '+optGradientCharts",
	"'optLoadUserHistCiphers'+' = '+optLoadUserHistCiphers",
	"'optMatrixCodeRain'+' = '+optMatrixCodeRain",
	"'optCoderainFollowCipher'+' = '+optCoderainFollowCipher",
	"'optHistTableCaption'+' = '+JSON.stringify(optHistTableCaption)",
	"'optNumerologyMode'+' = '+optNumerologyMode",
	"'astroSystem'+' = '+JSON.stringify(astroSystem)",
	"'astroViewMode'+' = '+JSON.stringify(astroViewMode)",
	"'coderainStyle'+' = '+JSON.stringify(coderainStyle)",
	"'coderainDensity'+' = '+coderainDensity",
	"'coderainSpeedMul'+' = '+coderainSpeedMul",
	"'interfaceHue'+' = '+interfaceHue",
	"'interfaceSat'+' = '+interfaceSat",
	"'interfaceLit'+' = '+interfaceLit",
	"'fontHue'+' = '+fontHue",
	"'fontSat'+' = '+fontSat",
	"'fontLit'+' = '+fontLit",
	"'coderainHue'+' = '+coderainHue",
	"'coderainSat'+' = '+coderainSat",
	"'coderainLit'+' = '+coderainLit",
	"'coderainColorPicked'+' = '+coderainColorPicked",
	"'optPhraseLimit'+' = '+optPhraseLimit",
	"'dbPageItems'+' = '+dbPageItems",
	"'dbScrollItems'+' = '+dbScrollItems",
	"'optForceTwoColumnLayout'+' = '+optForceTwoColumnLayout",
	"'optColoredCiphers'+' = '+optColoredCiphers",
	"'optGemSubstitutionMode'+' = '+optGemSubstitutionMode",
	"'optGemMultCharPos'+' = '+optGemMultCharPos",
	"'optGemMultCharPosReverse'+' = '+optGemMultCharPosReverse",
	'"encDefAlphArr"+" = \x27"+String(encPrevAlphStr).replace(/,/g,"")+"\x27"',
	'"encDefVowArr"+" = \x27"+String(encPrevVowStr).replace(/,/g,"")+"\x27"',
	'"encDefExcLetArr"+" = \x27"+String(encPrevExcLetStr).replace(/,/g,"")+"\x27"',
	"'optImageScale'+' = '+optImageScale",
	"'optFocusShowWordSums'+' = '+optFocusShowWordSums",
	"'optFocusShowBreakdown'+' = '+optFocusShowBreakdown",
	"'optFocusShowCipherChart'+' = '+optFocusShowCipherChart",
	"'optFocusShowHistoryTable'+' = '+optFocusShowHistoryTable"
]

var runOnceRestoreCalcSet = true
// keepSelection: the caller has just loaded a cipher selection of its own -
// a preset, a saved workspace, an imported file - and it must survive this.
//
// enableDefaultCiphers() used to be harmless here: it read defaultCipherArray,
// which initCiphers() had just rebuilt from whatever happened to be enabled,
// so it re-enabled the very ciphers it found. Now that Default means the
// built-in base-4 - which is what makes the Default button work after a preset
// exists - this line genuinely resets the selection, and every restore path
// was landing on Ordinal/Reduction/Reverse Ordinal/Reverse Reduction.
function initCalc(defSet = false, keepSelection = false) { // run after page has finished loading
	configureCalcInterface(true)
	if (defSet && typeof calcOpt !== 'undefined') importCalcOptions(calcOptions); // load settings from ciphers.js
	generateRndColors()
	if (runOnceRestoreCalcSet && window.localStorage.getItem('userCalcSettings') !== null) {
		runOnceRestoreCalcSet = false; restoreCalcSettingsLocalStorage(true); return; }
	saveInitialCiphers()
	initCiphers() // update default ciphers
	document.getElementById("calcOptionsPanel").innerHTML = "" // clear menu panel - a signed-in workspace restore can build it before this first run, and the menus were drawn twice
	createCalcMenus()
	if (!keepSelection) enableDefaultCiphers()
	saveCalcSettingsLocalStorage(true) // save default settings
	showWelcomeMessage("Query To Search Database")
}

var welcomeShown = false
function showWelcomeMessage(msg, durMs = 2500, delMs = 1250) {
	if (!welcomeShown){
		setTimeout(function(){
			displayCalcNotification(msg, durMs)
			welcomeShown = true
		}, delMs)
	}
}

function configureCalcInterface(initRun = false) { // switch interface layout (desktop or mobile devices)
	// initCodeRain() lives in coderain.js, which loads later in the page than
	// this file - a resize event firing in that window (seen from a fresh tab
	// straight after navigation) called this before that script had run.
	if (optMatrixCodeRain && !initRun && typeof initCodeRain === "function") { // update code rain
		clearInterval(code_rain) // reset previous instance
		document.getElementById("canv").style.display = "none"
		initCodeRain() // recalculate canvas size
		code_rain = setInterval(matrix, coderainFrameInterval())
		document.getElementById("canv").style.display = ""
	}
	if ($(window).width() < compactViewportWidth) { // viewport width (mobile)
		encodingMenuColumns = 1
		colorMenuColumns = 1
		enabledCiphColumns = 2
		optCompactCiphCount = 4
		chLimit = 17 // character limit, used to switch to a long breakdown style
		maxRowWidth = 20 // one row character limit (long breakdown)
		$('#queryDBbtn').val('Q') // change Query button label
	} else { // desktop
		encodingMenuColumns = 4
		colorMenuColumns = ($(window).width() < 1600) ? 2 : 4
		enabledCiphColumns = 4
		optCompactCiphCount = 8
		chLimit = 30 // character limit, used to switch to a long breakdown style
		maxRowWidth = 36 // one row character limit (long breakdown)
		$('#queryDBbtn').val('Query') // change Query button label
	}
	if (optForceTwoColumnLayout && $(window).width() > compactViewportWidth) { // override layout for desktop
		encodingMenuColumns = 2
		colorMenuColumns = 2
		enabledCiphColumns = 2
	}
}
window.addEventListener('resize', function(){ // update interface on window resize
	if (!mobileUserAgent && navigator.maxTouchPoints <= 1) { // touch keyboard on Windows devices changes window size
		configureCalcInterface();
		updateTables();
	}
})

// msg reaches here from several places that are not app-authored text -
// most notably profileUsePhrase, which includes another member's
// published phrase verbatim. Escaped before it ever touches .html(), same
// as every other user-controlled string in this app.
function displayCalcNotification(msg, timeMs = 1000) {
	if (document.getElementById('calcNotification') !== null) {
		document.getElementById('calcNotification').remove() }
	var alertDiv = $('<div />').appendTo('body');
	alertDiv.attr('id', 'calcNotification');
	alertDiv.html("<span>"+escHtml(msg)+"</span>")
	setTimeout(function() {alertDiv.remove()}, timeMs)
}

function createCalcMenus() {
	// Cyphers platform: the site's top bar (#siteTopBar) drops down over the
	// page from its top edge and carries the feature-list arrow, the site's
	// pages, the rain and the account, so the row keeps the calculator's own
	// tabs and Clear. Without the bar the row draws the site's pages and the
	// rain toggle itself, as before.
	// Options here is a member's Presets, CSV, Saved and Leaders (shown once
	// signed in); Export is back in the row, and About is the last tab before
	// Clear. What the calculator's own Options menu held is in Match (how the
	// table matches and counts) and Export (files and the database).
	var siteBar = document.getElementById("siteTopBar") !== null
	createCiphersMenu()
	createFindMatchesMenu()
	createFeaturesMenu()
	if (siteBar) createBarDropButton()
	if (siteBar) createMemberOptionsMenu()
	createExportMenu()
	createAboutMenu()
	if (!siteBar) createSiteLinks()
	if (!siteBar) createBgToggleButton()
	createAuthNavArea()
	arrangeCalcMenus()
	platformCornerMenus()
	if (siteBar) syncBarDrop()
}

// Cyphers platform: on a touch screen the site's top bar (#siteTopBar) comes
// down from an arrow drawn as the corner icons are, fixed in the top-right
// corner just before the focus-mode square; on a phone the row's first line
// ends at Features and what follows (Options, Export, About) starts the
// second, centred under it (platform.css .barDropBtn, .rowBreak). It
// presses the bar's own pull tab, so it brings the bar down and puts it away
// exactly as that does, and it points up while the bar is down. With a mouse
// the top edge brings the bar down, so the arrow stays out of the row.
function createBarDropButton() {
	var o = document.getElementById("calcOptionsPanel").innerHTML
	o += '<button type="button" id="barDropBtn" class="barDropBtn" onclick="toggleSiteBar()" aria-controls="siteTopBarDrawer" aria-expanded="false" aria-label="Bring the site menu down" title="Site menu">'
	o += '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="5 9 12 16 19 9"/></svg>'
	o += '</button><span class="rowBreak"></span>'
	document.getElementById("calcOptionsPanel").innerHTML = o
}

function toggleSiteBar() {
	var tab = document.querySelector("#siteTopBar .calcTopBarTab")
	if (tab !== null) tab.click()
	setTimeout(syncBarDrop, 60)
}

// the arrow follows the bar: it watches the bar's data-open (set while it is down)
var barDropObs = null, barDropBar = null
function syncBarDrop() {
	var bar = document.getElementById("siteTopBar")
	var btn = document.getElementById("barDropBtn")
	if (bar === null || btn === null) return
	if (bar !== barDropBar && typeof MutationObserver !== "undefined") {
		if (barDropObs === null) barDropObs = new MutationObserver(syncBarDrop)
		barDropObs.disconnect()
		barDropObs.observe(bar, { attributes: true, attributeFilter: ["data-open"] })
		barDropBar = bar
	}
	var down = bar.hasAttribute("data-open")
	btn.classList.toggle("barDropUp", down)
	btn.setAttribute("aria-expanded", down ? "true" : "false")
	btn.setAttribute("aria-label", down ? "Put the site menu away" : "Bring the site menu down")
}

// Cyphers platform: the history select icon (top-left) keeps its own
// checklist icon, and a click opens a short panel fixed under it with one
// button: Delete phrases, picking history phrases to remove - what a click on
// the icon did before. The rest of what that panel once held moved where it
// belongs: Numerology mode, New phrases first, Enter as words and how numbers
// are counted are in Match; Settings (JS) and Files & Database are in Export.
// Save, Load and Reset left (Options > Presets keeps named setups for
// members, and a visitor's settings now keep themselves - platform.js).
// The share icon (top-right) is a short menu of its own: the history table
// in motion, as a GIF or a video, then the share card.
function platformCornerMenus() {
	var box = document.getElementById("optionsCornerPanel")
	if (box === null) {
		box = document.createElement("div")
		box.id = "optionsCornerPanel"
		box.className = "cornerPanel"
		document.body.appendChild(box)
	}
	box.innerHTML = '<div class="dropdown-content cornerSlim">'
		+ '<input id="histDeleteBtn" class="intBtn intBtnDanger" type="button" value="&#128465; Delete phrases&hellip;" title="Pick the phrases to remove from the history table" onclick="cornerMenuClose(); histSelectionToggleMode(event)">'
		+ '</div>'
	platformShareMenu()
	// the Options icon is drawn even while the history table is empty
	histSelectCornerRender(true)
}

// Cyphers platform: the share icon's menu. Save as GIF and Save as Video are
// the History Table over the code rain, moving (export-motion.js listens for
// their ids); Share a Card is what the icon did on the original; Send to a
// Chat sends the phrase and its matches as a card (platformSendToChat below).
// Picking one closes the menu.
function platformShareMenu() {
	var box = document.getElementById("shareCornerPanel")
	if (box === null) {
		box = document.createElement("div")
		box.id = "shareCornerPanel"
		box.className = "cornerPanel"
		document.body.appendChild(box)
		box.addEventListener("click", function (e) {
			if (e.target.closest && e.target.closest(".intBtn")) cornerMenuClose()
		})
	}
	var o = '<div class="dropdown-content">'
	o += '<input id="btn-print-history-gif" class="intBtn" type="button" value="Save as GIF" title="The history table over the code rain, moving, as a GIF">'
	o += '<div style="margin: 0.5em;"></div>'
	o += '<input id="btn-print-history-video" class="intBtn" type="button" value="Save as Video" title="The history table over the code rain, as a video">'
	o += '<div style="margin: 0.5em;"></div>'
	o += '<input class="intBtn" type="button" value="Share a Card" title="Share current calculation" onclick="openShareCardPreview()">'
	o += '<div style="margin: 0.5em;"></div>'
	o += '<input class="intBtn" type="button" value="Send to a Chat" title="Send this phrase and its matches to a friend, a group chat or a lodge" onclick="platformSendToChat()">'
	o += '</div>'
	box.innerHTML = o
}

// Cyphers platform: Send to a Chat. The phrase in the breakdown, its number
// in the cipher shown there, and the history table's phrases with that same
// number in that cipher (its matches, up to 8 phrases in all), handed to the
// site as a match card: the site's sheet picks a friend, a group chat or a
// lodge and sends it (components/share/CalcShareBridge.tsx). Nothing is sent
// from here.
function platformSendToChat() {
	var model = (typeof shareCardModel === "function") ? shareCardModel() : null
	var ciph = (typeof shareActiveCipher === "function") ? shareActiveCipher() : null
	if (model === null || ciph === null) {
		displayCalcNotification("Add a phrase and turn on Word Breakdown to send it", 2800)
		return
	}
	if (optGemMultCharPos || optGemMultCharPosReverse) {
		displayCalcNotification("Cards use plain values: turn off letter multiplying first", 2800)
		return
	}
	var value = Number(model.total)
	if (!isFinite(value) || value < 0 || Math.floor(value) !== value) {
		displayCalcNotification("This number cannot go on a card", 2400)
		return
	}
	var phrases = [model.phrase]
	var seen = {}
	seen[model.phrase.toLowerCase()] = true
	var hist = (typeof sHistory !== "undefined" && Array.isArray(sHistory)) ? sHistory : []
	for (var i = 0; i < hist.length && phrases.length < 8; i++) {
		var p = String(hist[i]).trim()
		if (p === "" || p.length > 80 || seen[p.toLowerCase()]) continue
		if (gemForMatching(ciph, p) === value) {
			phrases.push(p)
			seen[p.toLowerCase()] = true
		}
	}
	var mode = optNumCalcMethod == 1 ? "full" : optNumCalcMethod == 2 ? "reduced" : "off"
	var card = { kind: "match", cipher: ciph.cipherName, mode: mode, value: value, phrases: phrases }
	if (typeof window.cyphersSendCard !== "function" || window.cyphersSendCard(card) !== true) {
		displayCalcNotification("Sending cards is not ready yet", 2400)
	}
}

// Cyphers platform: a member's Presets, CSV files, Saved phrases and the
// Leaders board, which open the calculator's own panel on that tab. Hidden
// until the visitor is signed in (auth-ui.js shows it as it redraws the
// account area).
function createMemberOptionsMenu() {
	var o = document.getElementById("calcOptionsPanel").innerHTML
	var signedIn = typeof authUser !== "undefined" && authUser !== null
	o += '<div id="memberOptionsTab" class="dropdown' + (signedIn ? '' : ' hideValue') + '">'
	o += '<button class="dropbtn">Options</button>'
	o += '<div class="dropdown-content calmMenu memberOptSlim"><div class="calmList">'
	o += '<input class="intBtn" type="button" value="&#9989; Presets" title="Your saved calculator setups" onclick="authNavOpenPanel(event, \'presets\')">'
	o += '<input class="intBtn" type="button" value="&#128196; CSV" title="Your saved CSV files" onclick="authNavOpenPanel(event, \'csv\')">'
	o += '<input class="intBtn" type="button" value="&#128190; Saved" title="Your saved phrases" onclick="authNavOpenPanel(event, \'entries\')">'
	o += '<input class="intBtn" type="button" value="&#127942; Leaders" title="The leaderboard: what members have published" onclick="authNavOpenPanel(event, \'leaderboard\')">'
	o += '</div></div></div>'
	document.getElementById("calcOptionsPanel").innerHTML = o
}

function cornerMenuToggle(name, e) {
	if (e && typeof e.stopPropagation === "function") e.stopPropagation()
	var box = document.getElementById(name + "CornerPanel")
	if (box === null) return
	var wasOpen = box.classList.contains("cornerPanelOpen")
	cornerMenuClose() // one at a time
	if (!wasOpen) box.classList.add("cornerPanelOpen")
	cornerMenuSyncIcons()
}

function cornerMenuClose() {
	var open = document.querySelectorAll(".cornerPanelOpen")
	for (var i = 0; i < open.length; i++) open[i].classList.remove("cornerPanelOpen")
	cornerMenuSyncIcons()
}

function cornerMenuSyncIcons() {
	var pairs = [[".histSelectModeBtn", "optionsCornerPanel"], ["#shareResultBtn", "shareCornerPanel"]]
	for (var i = 0; i < pairs.length; i++) {
		var icon = document.querySelector(pairs[i][0])
		var box = document.getElementById(pairs[i][1])
		if (icon === null) continue
		icon.setAttribute("aria-expanded", (box !== null && box.classList.contains("cornerPanelOpen")) ? "true" : "false")
	}
}

// a click anywhere else, or Escape, closes the open panel
document.addEventListener("click", function (e) {
	if (e.target.closest && e.target.closest(".cornerPanel, .histSelectModeBtn, #shareResultBtn")) return
	if (document.querySelector(".cornerPanelOpen") !== null) cornerMenuClose()
})
document.addEventListener("keydown", function (e) {
	if (e.key === "Escape" && document.querySelector(".cornerPanelOpen") !== null) cornerMenuClose()
})

// Cyphers platform: the pages of the rest of the site, drawn in the row
// only when the site's top bar is not on the page to carry them. Plain links
// - the calculator is a page of its own, every other page is drawn by the
// site, so moving between them is a full page load. The names are the ones
// the site's own menu uses (the routes keep their first names: /almanac is
// Index).
function createSiteLinks() {
	var o = document.getElementById("calcOptionsPanel").innerHTML
	o += '<a class="dropbtn siteNavLink" href="/legion">Legion</a>'
	o += '<a class="dropbtn siteNavLink" href="/decode">News</a>'
	o += '<a class="dropbtn siteNavLink" href="/video-store">Movies</a>'
	o += '<a class="dropbtn siteNavLink" href="/dates">Dates</a>'
	o += '<a class="dropbtn siteNavLink" href="/log">Log</a>'
	o += '<a class="dropbtn siteNavLink" href="/lodges">Lodges</a>'
	o += '<a class="dropbtn siteNavLink" href="/academy">Academy</a>'
	o += '<a class="dropbtn siteNavLink" href="/sync">Sync</a>'
	o += '<a class="dropbtn siteNavLink" href="/legacy">Legacy</a>'
	o += '<a class="dropbtn siteNavLink" href="/almanac">Index</a>'
	document.getElementById("calcOptionsPanel").innerHTML = o
}

// Cyphers platform: the row is three groups - the calculator's menus on the
// left, the site's pages in the middle, the rain toggle and the account on
// the right. Every create* function appends to the panel's innerHTML as it
// always has; this moves what they drew into the groups afterwards, so none
// of them had to change. Everything before the first site link is the left
// group, the site links are the middle, the rest is the right.
function arrangeCalcMenus() {
	var panel = document.getElementById("calcOptionsPanel")
	var left = document.createElement("span"); left.className = "navGroup navLeft"
	var mid = document.createElement("span"); mid.className = "navGroup navMid"
	var right = document.createElement("span"); right.className = "navGroup navRight"
	var nodes = Array.prototype.slice.call(panel.childNodes)
	var seenSite = false
	for (var i = 0; i < nodes.length; i++) {
		var n = nodes[i]
		if (n.nodeType !== 1) { panel.removeChild(n); continue }
		if (n.classList.contains("siteNavLink")) { seenSite = true; mid.appendChild(n); continue }
		if (seenSite) right.appendChild(n); else left.appendChild(n)
	}
	// The four fixed corner icons sit over the first line of the row. Two
	// empty floats the size of those clusters (platform.css .cornerHold) hold
	// that space on the first line only, so lines that wrap below the icons
	// get the full width. Floats land on the line they appear in, so both
	// come before everything else.
	var holdLeft = document.createElement("span"); holdLeft.className = "cornerHold cornerHoldLeft"
	var holdRight = document.createElement("span"); holdRight.className = "cornerHold cornerHoldRight"
	panel.appendChild(holdLeft)
	panel.appendChild(holdRight)
	panel.appendChild(left)
	panel.appendChild(mid)
	panel.appendChild(right)
}

function closeAllOpenedMenus() {
	if (colorControlsMenuOpened) toggleColorControlsMenu() // Colors Menu
	if (dateCalcMenuOpened) toggleDateCalcMenu() // Date Calculator
	if (editCiphersMenuOpened) toggleEditCiphersMenu() // Edit Ciphers
	if (encodingMenuOpened) toggleEncodingMenu() // Encoding
	if (typeof astroMenuOpened !== "undefined" && astroMenuOpened) toggleAstroMenu() // Astrology
	if (typeof profileMenuOpened !== "undefined" && profileMenuOpened) toggleProfileMenu() // Profile
	if (typeof masterDecoderMenuOpened !== "undefined" && masterDecoderMenuOpened) toggleMasterDecoderMenu() // Master Decoder
}

// ========================= Random Colors ==========================

var rndCol = { H: [], S: [], L: [] } // random colors for new ciphers
function generateRndColors() { rndCol.H = fillColArr(0, 359, 360/12); rndCol.S = fillColArr(20, 70, 10); rndCol.L = fillColArr(55, 70, 5) }
function fillColArr(min, max, step) { var i; var a = []; for (i = min; i <= max; i += step) a.push(i); return a } // inclusive
function getRndIndex(a) { return a[rndInt(0, a.length-1)] }

// ========================== Cyphers Menu ==========================

function createCiphersMenu() { // create menu with all cipher categories
    var o = document.getElementById("calcOptionsPanel").innerHTML

    o += '<div class="dropdown">'
    o += '<button class="dropbtn">Cyphers</button>'
    // Cyphers platform: drawn like the calm menus (16 Dec 2026). Every control
    // is the calculator's own handler; ciphMenuSync() below shows what is on.
    o += '<div class="dropdown-content ciphersContent calmMenu ciphCalm">'

    // Base-4 or CCRU in one press, like the rain button: the lit side is the
    // set that is on, and pressing it again switches to the other
    o += '<div class="ciphSw" role="group" aria-label="Switch the cyphers between Base-4 and CCRU">'
    o += '<button type="button" class="ciphSwOpt" data-set="Base-4" aria-pressed="false" onclick="cipherSetSwitch(&quot;Base-4&quot;)">Base-4</button>'
    o += '<button type="button" class="ciphSwOpt" data-set="CCRU" aria-pressed="false" onclick="cipherSetSwitch(&quot;CCRU&quot;)">CCRU</button>'
    o += '</div>'

    o += '<div class="ciphSets" role="group" aria-label="Turn on a set of cyphers">'
    o += '<button type="button" class="ciphSetBtn" data-set="empty" aria-pressed="false" onclick="disableAllCiphers()">Empty</button>'
    o += '<button type="button" class="ciphSetBtn" data-set="default" aria-pressed="false" onclick="enableDefaultCiphers()">Default</button>'
    o += '<button type="button" class="ciphSetBtn" data-set="allEn" aria-pressed="false" onclick="enableAllEnglishCiphers()">All (EN)</button>'
    o += '<button type="button" class="ciphSetBtn" data-set="all" aria-pressed="false" onclick="enableAllCiphers()">All</button>'
    o += '</div>'

    // Search, under the filter row. With a couple of hundred ciphers across a
    // dozen categories, finding one means knowing which category somebody
    // filed it under - so typing searches across all of them at once.
    o += '<div class="ciphSearchRow">'
    o += '<input type="text" id="ciphSearchBox" class="ciphSearchBox" placeholder="Search cyphers…" autocomplete="off" spellcheck="false" oninput="ciphSearchInput()" onkeydown="ciphSearchKey(event)">'
    o += '<span id="ciphSearchClear" class="ciphSearchClear hideValue" title="Clear the search" onclick="ciphSearchClear()">&#215;</span>'
    o += '</div>'

    o += '<div class="calmDiv"></div>'

    o += '<div class="ciphCatCol">'
    for (i = 0; i < cCat.length; i++) {
        let category = cCat[i];
        // A blank gap ahead of each of these two, marking where
        // cipherCategoryOrder (ciphers.js) moves from the named "main
        // branches" into the alphabetised group, and then into the
        // language group - a fixed pair of category names is simpler and
        // less fragile than trying to infer the boundary from list position.
        if (category === "Alphanumeric" || category === "Alchemology" || category === "Languages") {
            o += '<div class="ciphCatDivider"></div>'
        }
        // Apply 'gematriaClub' class only to the 'Gematria Club' category
        let extraClass = category === "Gematria Club" ? " gematriaClub" : "";
        // The category column is fixed width and the buttons do not wrap, so a
        // long name is simply cut off ("Cryptography" was). Anything past what
        // fits gets a slightly smaller face rather than being clipped.
        if (extraClass === "" && category.length > 10) extraClass = " ciphCatLong";
        // the original category button: just the name
        o += '<button type="button" class="intBtn2 ciphCatButton' + extraClass + '" value="' + category + '">' + category + '</button>';
    }
    o += '</div>'

    o += '<div class="ciphDetailCol">'
    o += '<div id="menuCiphCatDetailsArea">'
    o += '</div></div>'

    // Panels that act on ciphers live with the ciphers rather than in Options,
    // but below the list rather than above it: on a narrow screen they are the
    // widest thing in the menu, and having them first pushed the category
    // column down to a width that cut the longer names in half.
    o += '<div class="ciphToolRow"><center>'
    o += '<input class="intBtn3 ciphToolBtn" type="button" value="Color Controls" onclick="toggleColorControlsMenu()">'
    o += '<input id="edCiphBtn" class="intBtn3 ciphToolBtn" type="button" value="Edit Ciphers" onclick="toggleEditCiphersMenu()">'
    o += '<input class="intBtn3 ciphToolBtn" type="button" value="Encoding" onclick="toggleEncodingMenu()">'
    o += '</center></div>'

    o += '</div></div>'

    document.getElementById("calcOptionsPanel").innerHTML = o
    displayCipherCatDetailed(cCat[0]) // open first available category
}


$(document).ready(function(){
	$("body").on("mouseover", ".ciphCatButton", function () { // mouse over cipher category button
		displayCipherCatDetailed( $(this).val() );
	});

	$("body").on("click", ".ciphCatButton", function (e) {
		if (navigator.maxTouchPoints < 1) { // Left Click (desktop)
			toggleCipherCategory( $(this).val() ) // toggle category
		}
	});
});

// ---- the Base-4 / CCRU switch, and what the menu shows is on ---------------
//
// Cyphers platform (16 Dec 2026). The switch turns on exactly one set - the
// Base-4 category, or the CCRU eight below - the way Default turns on the
// default set. After every change the
// menu shows what is on: the set button (or switch side) that matches the
// selection exactly is lit, each category row counts its cyphers that are on,
// and the category open on the right is marked.

function ciphIndicesWhere(test) {
	var out = []
	for (var n = 0; n < cipherList.length; n++) if (test(cipherList[n])) out.push(n)
	return out
}
function ciphOnIndices() {
	return ciphIndicesWhere(function (c) { return c.enabled })
}
function ciphSameSet(a, b) {
	if (a.length !== b.length) return false
	for (var k = 0; k < a.length; k++) if (a[k] !== b[k]) return false
	return true
}
// The CCRU side of the switch: the eight the original calculator at
// ciphers.news opens with, not the CCRU category - Satanic Gematria
// is in it. They show in the calculator's own cypher order, so Ordinal (the
// first of Base-4) came first; on 17 Dec it was swapped for Based
// Atlanteanism Denovated so the set starts with Alphanumeric Qabbala. Kept in step with CCRU_SET in
// src/lib/cyphers/packs.ts.
var ccruSwitchSet = ["Alphanumeric Qabbala", "Numeric QWERTY", "QWERTY", "Synx", "Satanic Gematria", "Based Atlanteanism", "Based Atlanteanism Denovated", "Standard"]

function ciphSetOf(name) {
	if (name === "empty") return []
	if (name === "CCRU") return ciphIndicesWhere(function (c) { return ccruSwitchSet.indexOf(c.cipherName) > -1 })
	if (name === "default") {
		var names = defaultCipherNames()
		return ciphIndicesWhere(function (c) { return names.indexOf(c.cipherName) > -1 })
	}
	if (name === "allEn") return ciphIndicesWhere(function (c) {
		return notEnglishCategories.indexOf(c.cipherCategory) < 0 && c.cArr.indexOf(97) > -1 && (c.cipherCategory !== "Extra" || optShowExtraCiphers)
	})
	if (name === "all") return ciphIndicesWhere(function (c) { return c.cipherCategory !== "Extra" || optShowExtraCiphers })
	return ciphIndicesWhere(function (c) { return c.cipherCategory === name })
}

function cipherSetSwitch(cat) {
	// pressing the side that is already on switches to the other one
	if (ciphSameSet(ciphOnIndices(), ciphSetOf(cat))) cat = (cat === "Base-4") ? "CCRU" : "Base-4"
	prevCiphIndex = -1 // reset cipher selection
	var want = ciphSetOf(cat)
	var cur_chkbox
	for (var n = 0; n < cipherList.length; n++) {
		var on = want.indexOf(n) > -1
		cipherList[n].enabled = on
		cur_chkbox = document.getElementById("cipher_chkbox"+n)
		if (cur_chkbox !== null) cur_chkbox.checked = on
	}
	updateTables() // update
}

function ciphMenuSync() {
	var menu = document.querySelector(".ciphCalm")
	if (menu === null || typeof cipherList === "undefined") return
	var on = ciphOnIndices()
	var lit = menu.querySelectorAll("[data-set]")
	for (var a = 0; a < lit.length; a++) lit[a].setAttribute("aria-pressed", ciphSameSet(on, ciphSetOf(lit[a].getAttribute("data-set"))) ? "true" : "false")
	var rows = menu.querySelectorAll(".ciphCatButton")
	for (var r = 0; r < rows.length; r++) {
		if (rows[r].value === ciphLastCat) rows[r].setAttribute("aria-current", "true")
		else rows[r].removeAttribute("aria-current")
	}
}

// every change to the selection goes through updateTables, so the menu follows it there
var ciphTablesUpdate = updateTables
updateTables = function () {
	var out = ciphTablesUpdate.apply(this, arguments)
	ciphMenuSync()
	return out
}

// ---- cypher search ----------------------------------------------------
//
// Filters what the panel shows, and nothing else: cipherList is untouched, so
// which ciphers are on is exactly what the Empty / Default / All buttons left
// enabled. Those tick states show through the results, so the two work
// together - search to find, tick to enable.
//
// A search spans every category rather than the open one. Typing "eng" to be
// told there is no English Ordinal, because you happened to be looking at
// Languages, would be worse than no search at all.

var ciphSearchTerm = ""
var ciphLastCat = null // the category to go back to when the search is cleared

function ciphSearchInput() {
	var box = document.getElementById("ciphSearchBox")
	ciphSearchTerm = (box === null) ? "" : box.value.trim()
	var x = document.getElementById("ciphSearchClear")
	if (x !== null) x.classList.toggle("hideValue", ciphSearchTerm === "")
	if (ciphSearchTerm === "") displayCipherCatDetailed(ciphLastCat || cCat[0])
	else displayCipherSearch(ciphSearchTerm)
}

function ciphSearchClear() {
	var box = document.getElementById("ciphSearchBox")
	if (box !== null) { box.value = ""; box.focus() }
	ciphSearchInput()
}

function ciphSearchKey(e) {
	if (e.key === "Escape" || e.keyCode === 27) { ciphSearchClear(); e.preventDefault() }
}

// One row per matching cipher, in cipherList order, with the category it came
// from beside the name - without it a flat list of two hundred names gives no
// clue why "Reduction" appears three times.
function displayCipherSearch(term) {
	var q = String(term).toLowerCase()
	var o = '<table class="cipherCatDetails"><tbody>'
	var hits = 0

	for (var i = 0; i < cipherList.length; i++) {
		if (cipherList[i].cipherName.toLowerCase().indexOf(q) === -1) continue
		hits++
		var chk = cipherList[i].enabled ? " checked" : ""
		o += '<tr><td><label class="chkLabel ciphCheckboxLabel2">'
		o += ciphSearchMark(cipherList[i].cipherName, q)
		o += '<span class="ciphSearchCat">' + cipherList[i].cipherCategory + '</span>'
		o += '<input type="checkbox" id="cipher_chkbox' + i + '" onclick="toggleCipher(' + i + ')"' + chk + '><span class="custChkBox"></span></label></td></tr>'
	}
	o += '</tbody></table>'

	if (hits === 0) {
		o = '<div class="ciphSearchNone">No cypher matches &ldquo;' + escHtml(term) + '&rdquo;</div>'
	}
	document.getElementById("menuCiphCatDetailsArea").innerHTML = o
}

// the matched run in bold, so it is obvious why a name came back
function ciphSearchMark(name, q) {
	var i = name.toLowerCase().indexOf(q)
	if (i < 0) return escHtml(name)
	return escHtml(name.slice(0, i)) + '<b class="ciphSearchHit">' + escHtml(name.slice(i, i + q.length)) + '</b>' + escHtml(name.slice(i + q.length))
}

// Categories with a lead-in note and a few cyphers called out separately
// below the main checkbox list, rather than left in the plain alphabetical
// grid - keyed by category name so displayCipherCatDetailed() stays a single
// render pass instead of growing another curCat === "X" branch per category
// that wants this treatment.
var cipherCatSpecial = {
	"Archaic": {
		note: "Archaic English from the 15-1600s:",
		subNote: "Cyphers attributed to Francis Bacon:",
		pinned: ["Bacon Kaye", "Modern Kaye"]
	},
	"CCRU": {
		// only Alphanumeric Qabbala is the CCRU's own; the rest of the main
		// list are fans' cyphers, under a note of their own (16 Dec)
		note: "Attributed to the CCRU during y2k:",
		lead: ["Alphanumeric Qabbala"],
		restNote: "Modern Cyphers by fans of the CCRU 2025-2026:",
		pinned: ["Standard", "Synx"],
		// one short note per pinned cypher instead of a shared subNote, each
		// directly above its own checkbox
		pinnedNotes: {
			"Standard": "Historical english gematria cipher:",
			"Synx": "Modern cipher, discovered in 2023:"
		}
	}
}

// Shorter labels for the Cyphers menu list only.
//
// The list is a narrow column, so a long name wraps onto two or three lines
// and the row stops scanning as one item. Everywhere the cypher is actually
// doing something - the results table, the word breakdown, the chart, exports,
// saved settings - keeps the full name, because that is where knowing exactly
// which cypher produced a number matters.
//
// Keyed on the real cipherName, which is what the rest of the app stores and
// matches on; nothing here changes a cypher's identity.
// Only names that actually overflow the column belong here. "Based
// Atlanteanism" fits on one line as it is, so it keeps its full name and only
// the longer one is abbreviated.
var cipherListingNames = {
	"Based Atlanteanism Denovated": "BA Denovated"
}

function cipherListingName(name) {
	var short = cipherListingNames[name]
	return (short === undefined) ? name : short
}

function cipherCheckboxRow(i) {
	var chk = cipherList[i].enabled ? " checked" : ""
	return '<tr><td><label class="chkLabel ciphCheckboxLabel2" title="'+cipherList[i].cipherName+'">'+cipherListingName(cipherList[i].cipherName)+'<input type="checkbox" id="cipher_chkbox'+i+'" onclick="toggleCipher('+i+')"'+chk+'><span class="custChkBox"></span></label></td></tr>'
}

function displayCipherCatDetailed(curCat) {
	ciphLastCat = curCat
	// a category click is a deliberate move away from the search results
	if (ciphSearchTerm !== "") {
		var sb = document.getElementById("ciphSearchBox")
		if (sb !== null) sb.value = ""
		ciphSearchTerm = ""
		var sx = document.getElementById("ciphSearchClear")
		if (sx !== null) sx.classList.add("hideValue")
	}
	var o = ""
	var special = cipherCatSpecial[curCat]
	if (navigator.maxTouchPoints > 1) {
		o += '<input class="intBtn3" type="button" value="Toggle Category" style="width: 100%; margin-top: 0.1em" onclick="toggleCipherCategory(&quot;'+curCat+'&quot;)">'
		o += '<div style="padding: 0.25em;"></div>'
	}
	if (special) o += '<div class="ciphCatNote">' + special.note + '</div>'

	// a category with a lead: those cyphers under the first note, the rest of
	// the main list under restNote
	var lead = (special && special.lead) ? special.lead : null
	if (lead) {
		o += '<table class="cipherCatDetails"><tbody>'
		for (var l = 0; l < lead.length; l++) {
			var li = cipherList.findIndex(function (c) { return c.cipherCategory === curCat && c.cipherName === lead[l] })
			if (li !== -1) o += cipherCheckboxRow(li)
		}
		o += '</tbody></table>'
		o += '<div class="ciphCatNote">' + special.restNote + '</div>'
	}

	o += '<table class="cipherCatDetails"><tbody>'
	for (i = 0; i < cipherList.length; i++) {
		if (cipherList[i].cipherCategory == curCat && !(special && special.pinned.indexOf(cipherList[i].cipherName) !== -1) && !(lead && lead.indexOf(cipherList[i].cipherName) !== -1)) {
			o += cipherCheckboxRow(i)
		}
	}
	o += '</tbody></table>'

	if (special && special.pinnedNotes) {
		// each pinned cypher gets its own short note directly above its own
		// checkbox, rather than one note shared across all of them
		for (var p = 0; p < special.pinned.length; p++) {
			var name = special.pinned[p]
			var idx = cipherList.findIndex(function (c) { return c.cipherCategory === curCat && c.cipherName === name })
			if (idx === -1) continue
			if (special.pinnedNotes[name]) o += '<div class="ciphCatNote">' + special.pinnedNotes[name] + '</div>'
			o += '<table class="cipherCatDetails"><tbody>' + cipherCheckboxRow(idx) + '</tbody></table>'
		}
	} else if (special && special.subNote) {
		o += '<div class="ciphCatNote">' + special.subNote + '</div>'
		o += '<table class="cipherCatDetails"><tbody>'
		for (var p = 0; p < special.pinned.length; p++) {
			var idx = cipherList.findIndex(function (c) { return c.cipherCategory === curCat && c.cipherName === special.pinned[p] })
			if (idx !== -1) o += cipherCheckboxRow(idx)
		}
		o += '</tbody></table>'
	}

	document.getElementById("menuCiphCatDetailsArea").innerHTML = o
	ciphMenuSync()
}

// =========================== About Menu ===========================

// Cyphers platform: the four help buttons first, one per line and always
// there; then four sections that open with a click, one at a time, like the
// site's side panel: Co-Founder Sites, Follow, GitHub and Other Calcs. Every
// button keeps the handler it had. The credit for GEMATRO, which this
// calculator is based on, opens a panel (displayGematroCredit).
function createAboutMenu() { // create menu with all cipher catergories
	var o = document.getElementById("calcOptionsPanel").innerHTML

	o += '<div class="dropdown" id="aboutTab">'
	o += '<button class="dropbtn">About</button>'
	o += '<div class="dropdown-content dropdown-about calmMenu aboutSlim">'

	o += '<div class="calmList">'
	o += '<input class="intBtn" type="button" value="&#9989; Quickstart" title="Quickstart Guide" onclick="displayQuickstartGuide()">'
	o += '<input class="intBtn" type="button" value="&#128214; Cyphers Info" title="How every cypher works" onclick="displayCyphersInfoPanel()">'
	o += '<input class="intBtn" type="button" value="&#127891; Guided Tour" onclick="tourRestart()">'
	o += '<input class="intBtn" type="button" value="&#128172; Contact Us" onclick="displayContactPanel()">'
	o += '</div>'
	o += '<div class="calmDiv"></div>'

	o += aboutFoldHtml("&#128154;", "Co-Founder Sites", '<div class="calmChips">'
		+ '<button type="button" class="calmChip" onclick="gotoCiphersNews()">Ciphers News</button>'
		+ '<button type="button" class="calmChip" onclick="gotoAlektryonBlog()">Gematria Research</button>'
		+ '<button type="button" class="calmChip" onclick="gotoPhythagram()">PHYTHAGRAM</button>'
		+ '</div>')
	o += aboutFoldHtml("&#128242;", "Follow", '<div class="calmPair calmFollow">'
		+ '<button type="button" class="intBtn" title="Cyphers on YouTube" onclick="gotoCyphersYoutube()">&#127916; YouTube</button>'
		+ '<button type="button" class="intBtn" title="Cyphers on Discord" onclick="gotoDiscordServer()">&#128187; Discord</button>'
		+ '<button type="button" class="intBtn" title="Cyphers on X" onclick="gotoX()">&#128241; X</button>'
		+ '<button type="button" class="intBtn" title="@cyphersnews on Instagram" onclick="gotoInstagram()">&#128248; IG</button>'
		+ '</div>')
	o += aboutFoldHtml("&#128187;", "GitHub", '<div class="calmList">'
		+ '<button type="button" class="intBtn" title="Based on GEMATRO (2021)" onclick="displayGematroCredit()">Gematro 2021</button>'
		+ '<button type="button" class="intBtn" title="Alektryon Github 2021" onclick="gotoAlektryonRepo()">Alektryon 2021</button>'
		+ '<button type="button" class="intBtn" title="Cyphers Github 2023" onclick="gotoCyphersRepo()">Cyphers 2023</button>'
		+ '<button type="button" class="intBtn" title="Hyperdope Github 2023" onclick="gotoGitHubRepo()">Hyperdope 2023</button>'
		+ '</div>')
	o += aboutFoldHtml("&#129518;", "Other Calcs", '<div class="calmChips">'
		+ '<button type="button" class="calmChip" title="Alektryon Calculator" onclick="gotoAlektryonCalculator()">Alektryon</button>'
		+ '<button type="button" class="calmChip" onclick="gotoBasedAtlantis()">Based Atlanteanism</button>'
		+ '<button type="button" class="calmChip" title="Doomcrypt Subdecadence" onclick="gotoDoomcryptSubdecadence()">Doomcrypt</button>'
		+ '<button type="button" class="calmChip" title="Geomatria Calculator" onclick="gotoGeomatria()">Geomatria</button>'
		+ '<button type="button" class="calmChip" title="Gematrinator Calculator" onclick="gotoGEMATRINATOR()">Gematrinator</button>'
		+ '<button type="button" class="calmChip" title="Qliphoth Calculator" onclick="gotoQliphoth()">Qliphoth</button>'
		+ '</div>')

	o += '</div></div>'

	document.getElementById("calcOptionsPanel").innerHTML = o
}

// one of About's sections: a row that opens and closes the body under it
function aboutFoldHtml(icon, label, body) {
	return '<div class="calmSec">'
		+ '<button type="button" class="calmFold" aria-expanded="false" onclick="calmFoldToggle(this)"><span aria-hidden="true">' + icon + '</span>' + label + '<span class="calmChev" aria-hidden="true">&#9656;</span></button>'
		+ '<div class="calmBody">' + body + '</div>'
		+ '</div>'
}

// opens one section and closes the others in the same menu
function calmFoldToggle(btn) {
	var sec = btn.parentNode
	var wasOpen = sec.classList.contains("calmSecOpen")
	var menu = sec.parentNode
	var all = menu.querySelectorAll(".calmSec")
	for (var i = 0; i < all.length; i++) {
		if (all[i].parentNode !== menu) continue
		all[i].classList.remove("calmSecOpen")
		var b = all[i].querySelector(".calmFold")
		if (b !== null) b.setAttribute("aria-expanded", "false")
	}
	if (!wasOpen) {
		sec.classList.add("calmSecOpen")
		btn.setAttribute("aria-expanded", "true")
	}
}

function gotoCyphersRepo() { window.open("https://github.com/CyphersNews/gematro-hyperdope", "_blank", "noopener") }

function gotoGitHubRepo() { window.open("https://github.com/malonehunter/hyperdope-gematria", "_blank", "noopener") }

function gotoAlektryonBlog () {window.open("https://gematriaresearch.blogspot.com/", "_blank", "noopener") }

function gotoAlektryonCalculator() { window.open("https://alektryon.github.io/gematria/", "_blank", "noopener") }

function gotoAlektryonRepo() { window.open("https://github.com/Alektryon/gematria", "_blank", "noopener") }

function gotoBasedAtlantis() { window.open("https://basedatlantis.neocities.org/", "_blank", "noopener") }

function gotoGeomatria() { window.open("https://resonatingloop.github.io/geomatria/", "_blank", "noopener") }

function gotoQliphoth() { window.open("https://qliphoth.systems/", "_blank", "noopener") }

function gotoCiphersNews () {window.open("https://ciphers.news", "_blank", "noopener") }

function gotoPhythagram() { window.open("https://phythagram.com/", "_blank", "noopener") }

function gotoCyphersYoutube() { window.open("https://www.youtube.com/channel/UCg2_MXc1Q8AajN_n9kqIltQ", "_blank", "noopener") }

function gotoDiscordServer() { window.open("https://discord.gg/SJjN64x3h7", "_blank", "noopener") }

function gotoX() { window.open("https://twitter.com/CyphersNews", "_blank", "noopener") }

function gotoInstagram() { window.open("https://www.instagram.com/cyphersnews/", "_blank", "noopener") }

function gotoHyperdopeBlog () {window.open("https://calc.hyperdope.com/", "_blank", "noopener") }

function gotoGEMATRINATOR () {window.open("https://gematrinator.com/", "_blank", "noopener") }

function gotoDoomcryptSubdecadence() { window.open("https://doomcrypt.github.io/subdecadence/", "_blank", "noopener") }

// =========================== Focus Mode ============================
//
// A lot of shares of this calculator turn out to just be a plain screenshot
// of the page as it stands, nav row and phrase box included - not the
// dedicated PNG export. Rather than fighting that, this hides the
// persistent chrome (the nav row and the phrase box) so that screenshot is
// already clean by the time someone takes it. Nothing is deleted or reset -
// #focusModeBtn (index.html) toggles one class on <body>, everything else
// still exists underneath and reappears exactly as it was.
function toggleFocusMode() {
	document.body.classList.toggle("focusMode")
	var on = document.body.classList.contains("focusMode")
	applyFocusModeVisibility()
	// #focusOptionsBtn is on in both modes, but its panel follows the mode:
	// the everyday display ticks in the normal view, only the Focus Mode picks
	// in focus mode. An open panel swaps its ticks in place as the mode flips.
	refreshFocusOptionsPanel()
	focusOptionsBtnLabel(on)
	var btn = document.getElementById("focusModeBtn")
	if (btn === null) return
	btn.title = on ? "Exit focus mode" : "Focus mode: hide the menu and phrase box for a clean screenshot (tap again to restore)"
	btn.setAttribute("aria-pressed", on ? "true" : "false")
}

// What appears in Focus Mode, besides the enabled-cyphers badges and the
// letter/word count, which are always hidden there. These are ordinary
// calcOptionsArr entries (see the array near the top of this file), so they
// save to localStorage, a synced workspace, and any named preset exactly
// like every other option - no extra plumbing needed to make them "part of
// the preset save".
//
// "Word sums" is the equation line - "phrase = total (cipher)" - not the
// in-grid per-word totals (52, 71, 37), which live under "Breakdown"
// instead, along with the letters, their values, and the grid's own total.
var optFocusShowWordSums = false
var optFocusShowBreakdown = false
var optFocusShowCipherChart = true
var optFocusShowHistoryTable = true

// Re-applied on every checkbox change, and whenever Focus Mode itself is
// turned on - the focusHide* classes only do anything combined with
// body.focusMode (styles.css), so calling this while focus mode is off is
// harmless and keeps the two from ever getting out of sync.
function applyFocusModeVisibility() {
	document.body.classList.toggle("focusHideWordSums", !optFocusShowWordSums)
	document.body.classList.toggle("focusHideBreakdown", !optFocusShowBreakdown)
	document.body.classList.toggle("focusHideCipherChart", !optShowCipherChart || !optFocusShowCipherChart)
	document.body.classList.toggle("focusHideHistoryTable", !optFocusShowHistoryTable)

	var focusInputs = document.querySelectorAll("[data-focus-option]")
	for (var i = 0; i < focusInputs.length; i++) {
		var name = focusInputs[i].getAttribute("data-focus-option")
		if (typeof window[name] === "boolean") focusInputs[i].checked = window[name]
	}
}

// The stored option is truth; chart markup, classes and any currently-open
// control panel are projections of it. This is deliberately idempotent so
// restore/import/redraw paths can converge here without replaying a toggle.
function applyCipherChartVisibility() {
	var chart = document.getElementById("ChartSpot")
	if (chart !== null) chart.classList.toggle("hideValue", !optShowCipherChart)

	var checkbox = document.getElementById("chkbox_CC")
	if (checkbox !== null) checkbox.checked = optShowCipherChart

	applyFocusModeVisibility()
}

function focusOptionSet(varName, checked) {
	window[varName] = checked
	applyFocusModeVisibility()
}

// One tick in the sliders panel, drawn as the ticks in the Match tab are.
// note: when set, the tick is dimmed and the note is its tooltip (the Focus
// Mode cipher chart can only show while the cipher chart itself is on).
function focusOptionRow(label, varName, checked, note) {
	return '<div class="optionElement calmChk'+(note ? ' calmChkOff" title="'+note : '')+'"><label class="chkLabel ciphCheckboxLabel2">'+label+'<input type="checkbox" data-focus-option="'+varName+'" onchange="focusOptionSet(&quot;'+varName+'&quot;, this.checked)"'+(checked ? ' checked' : '')+'><span class="custChkBox"></span></label></div>'
}

// Same tick, but for the display options that moved here out of the Options
// menu: those already have their own conf_* handler and a chkbox_* id other
// code looks up, so both are kept rather than routed through focusOptionSet().
function displayOptionRow(label, id, handler, checked, valueDriven) {
	var call = valueDriven ? handler+'(this.checked)' : handler+'()'
	return '<div class="optionElement calmChk"><label class="chkLabel ciphCheckboxLabel2">'+label+'<input type="checkbox" id="'+id+'" onclick="'+call+'"'+(checked ? ' checked' : '')+'><span class="custChkBox"></span></label></div>'
}

// What the sliders panel holds, which depends on the mode: in the normal view
// the everyday display toggles (they change what the calculator shows, and are
// one click away here instead of two through a menu); in Focus Mode only the
// picks for what stays on screen there, as nothing else applies in that mode.
function focusOptionsPanelInner() {
	var o = ''
	if (document.body.classList.contains("focusMode")) {
		o += '<div class="calmHead">&#127919; Focus mode shows</div>'
		o += focusOptionRow("Word sums", "optFocusShowWordSums", optFocusShowWordSums)
		o += focusOptionRow("Breakdown", "optFocusShowBreakdown", optFocusShowBreakdown)
		o += focusOptionRow("Cipher chart", "optFocusShowCipherChart", optFocusShowCipherChart, optShowCipherChart ? "" : "Switch Cipher Chart on in the normal view first")
		o += focusOptionRow("History table", "optFocusShowHistoryTable", optFocusShowHistoryTable)
		return o
	}

	// --- what the breakdown and chart show
	o += '<div class="calmHead">&#128421;&#65039; Display</div>'
	o += displayOptionRow("Word Breakdown", "chkbox_WB", "conf_WB", optWordBreakdown)
	o += displayOptionRow("Compact Breakdown", "chkbox_CB", "conf_CB", optCompactBreakdown)
	o += displayOptionRow("Cipher Chart", "chkbox_CC", "conf_CC", optShowCipherChart, true)
	o += displayOptionRow("Letter/Word Count", "chkbox_LWC", "conf_LWC", optLetterWordCount)
	o += displayOptionRow("Gradient Charts", "chkbox_GC", "conf_GC", optGradientCharts)

	// --- reading phrases, and the database
	o += '<div class="calmLbl">&#128450;&#65039; Phrases &amp; database</div>'
	o += displayOptionRow("Ignore Comments [...]", "chkbox_APC", "conf_APC", optAllowPhraseComments)
	o += displayOptionRow("Live Database Mode", "chkbox_LDM", "conf_LDM", liveDatabaseMode)
	return o
}

// The panel behind the sliders icon in the top left; the icon toggles it.
function toggleFocusOptionsPanel() {
	var existing = document.getElementById("focusOptionsPanel")
	if (existing !== null) { existing.remove(); return }
	$('<div id="focusOptionsPanel" class="focusOptionsPanel calmMenu calmPanel">'+focusOptionsPanelInner()+'</div>').appendTo('body')
}

// Redraws an open panel for the current mode; does nothing while it is shut.
function refreshFocusOptionsPanel() {
	var panel = document.getElementById("focusOptionsPanel")
	if (panel !== null) panel.innerHTML = focusOptionsPanelInner()
}

// The icon's name follows the panel it opens.
function focusOptionsBtnLabel(on) {
	var btn = document.getElementById("focusOptionsBtn")
	if (btn === null) return
	var name = on ? "What Focus Mode shows" : "Display options"
	btn.title = name
	btn.setAttribute("aria-label", name)
}

// ========================= Options Menu ===========================

// The Options tab is gone. Its display toggles moved to the focus options
// panel behind the sliders icon in the top left (toggleFocusOptionsPanel),
// and everything else - Number/Gematria Calculation, the database controls,
// Switch Ciphers, Clear History - moved into the Matches tab, next to the
// results those settings actually change. Nothing was dropped along the way.

function conf_SEC() { // Show Extra Ciphers
	optShowExtraCiphers = !optShowExtraCiphers
	if (optShowExtraCiphers) {
		if (cCat.indexOf("Extra") == -1) cCat.push("Extra") // add Extra category
	} else {
		if (cCat.indexOf("Extra") !== -1) cCat.splice(cCat.indexOf("Extra"),1) // remove Extra category
	}
	document.getElementById("calcOptionsPanel").innerHTML = "" // redraw menu
	createCalcMenus()
	if (userDBlive.length !== 0) { // restore controls if live database is loaded
		$("#clearDBqueryBtn").removeClass("hideValue") // clear button
		$("#unloadDBBtn").removeClass("hideValue") // unload database button
		$("#btn-export-db-query").removeClass("hideValue") // export button
	}
}

function conf_CCM() { // Cross Cipher Match
	optFiltCrossCipherMatch = !optFiltCrossCipherMatch
	if (optFiltCrossCipherMatch) {
		optFiltSameCipherMatch = false
		chkSCM = document.getElementById("chkbox_SCM")
		if (chkSCM !== null) chkSCM.checked = false
	} else if (!optFiltCrossCipherMatch && !optFiltSameCipherMatch) {
		optFiltCrossCipherMatch = true // can't disable both, revert to cross match as default
		chkCCM = document.getElementById("chkbox_CCM")
		if (chkCCM !== null) chkCCM.checked = true
	}
}

function conf_SCM() { // Same Cipher Match
	optFiltSameCipherMatch = !optFiltSameCipherMatch
	if (optFiltSameCipherMatch) {
		optFiltCrossCipherMatch = false
		chkCCM = document.getElementById("chkbox_CCM")
		if (chkCCM !== null) chkCCM.checked = false
	} else if (!optFiltCrossCipherMatch && !optFiltSameCipherMatch) {
		optFiltCrossCipherMatch = true // can't disable both, revert to cross match as default
		chkCCM = document.getElementById("chkbox_CCM")
		if (chkCCM !== null) chkCCM.checked = true
	}
}

function conf_SOM() { // Show Only Matching
	optShowOnlyMatching = !optShowOnlyMatching
	if (optShowOnlyMatching) { alphaHlt = 0; } else { alphaHlt = 0.15; } 
	if (optFiltCrossCipherMatch) {
		updateTables()
	} else if (optFiltSameCipherMatch) {
		updateHistoryTableSameCiphMatch()
	}
}

function conf_APC() { // Allow Phrase Comments
	optAllowPhraseComments = !optAllowPhraseComments
	updateTables()
}

function conf_LWC() { // Letter/Word Count
	optLetterWordCount = !optLetterWordCount
	updateWordBreakdown()
}

function conf_WB() { // Word Breakdown
	optWordBreakdown = !optWordBreakdown
	updateWordBreakdown()
}

function conf_CB() { // Compact Breakdown
	optCompactBreakdown = !optCompactBreakdown
	updateWordBreakdown()
}

function conf_CC(checked) { // Cipher Chart
	optShowCipherChart = (typeof checked === "boolean") ? checked : !optShowCipherChart
	updateWordBreakdown()
	applyCipherChartVisibility()
}

function conf_GC() { // Gradient Charts
	optGradientCharts = !optGradientCharts
	updateWordBreakdown()
}

function conf_SWC() { // Switch Ciphers (CSV)
	optLoadUserHistCiphers = !optLoadUserHistCiphers
}

function conf_LDM() { // Live Database Mode
	liveDatabaseMode = !liveDatabaseMode
}

function conf_NPGF() { // New Phrases Go First
	optNewPhrasesGoFirst = !optNewPhrasesGoFirst
}

function conf_DPI() { // Database Page Items
	var element = document.getElementById("dbPageItemsBox")
	dbPageItems = Number(element.value)
	if (document.getElementById("QueryTable") !== null) { // redraw query table if it exists
		st = Number( document.getElementById('queryPosInput').value )
		if (st < 0) {
			st = 0
			$(this).val(0)
		}
		n = dbPageItems
		$("#queryArea").html() // clear previous table
		updateDatabaseQueryTable(st, n) // redraw table at new position
	}
}

function conf_DSI() { // Database Scroll Items
	var element = document.getElementById("dbScrollItemsBox")
	dbScrollItems = Number(element.value)
}

function conf_MCR() { // Matrix Code Rain
	optMatrixCodeRain = !optMatrixCodeRain
	toggleCodeRain()
}

// The caption is user text going straight into innerHTML, so it is escaped.
function escHtml(s) {
	return String(s === null || s === undefined ? "" : s)
		.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;").replace(/'/g, "&#39;")
}

// Digital root, preserving the numerology master numbers 11, 22 and 33.
// Returns every step so the table can show the whole chain.
function reductionChain(num) {
	var out = [num]
	var n = parseInt(num, 10)
	if (isNaN(n)) return out
	var guard = 0
	while (n > 9 && n !== 11 && n !== 22 && n !== 33 && guard++ < 20) {
		var sum = 0, str = String(n)
		for (var i = 0; i < str.length; i++) sum += Number(str.charAt(i))
		n = sum
		out.push(n)
	}
	return out
}

function conf_NMD() { // Numerology Mode
	optNumerologyMode = !optNumerologyMode
	// matching on a reduction chain makes no sense, so the filter is parked
	var hb = document.getElementById("highlightBox")
	if (hb !== null) {
		hb.disabled = optNumerologyMode
		if (optNumerologyMode) hb.value = ""
	}
	updateTables()
}

// Set from the right-click menu. Appears in the History Table's corner cell,
// so it is carried into the printed and CSV exports.
// Edits the caption in place rather than through window.prompt().
//
// A prompt is easy to suppress - one "stop this page creating dialogs" and the
// menu item silently does nothing - and it is miserable on a phone. Worse, an
// empty caption rendered as an empty cell, so with nothing typed there was
// nothing on screen at all and the feature looked like it had vanished. The
// cell now shows a faint prompt when empty and is click-to-edit.
function conf_HTC() {
	var cell = document.querySelector(".mP")
	if (cell === null) { // no history table on screen to caption
		displayCalcNotification("Add a phrase first, then name the table", 2200)
		return
	}
	captionStartEdit(cell)
}

function captionStartEdit(cell) {
	if (cell.querySelector("input") !== null) return // already editing

	var input = document.createElement("input")
	input.type = "text"
	input.className = "mPEdit"
	input.maxLength = 120
	input.value = optHistTableCaption
	input.placeholder = "Name this table"

	cell.innerHTML = ""
	cell.appendChild(input)

	// grow the field with the text, so a long name is typed on one line
	// instead of being wrapped inside the narrow corner cell
	var fit = function () {
		input.style.width = "0px"
		input.style.width = Math.max(input.scrollWidth, 80) + "px"
	}
	fit()
	input.addEventListener("input", fit)

	input.focus()
	input.select()

	var finish = function (save) {
		if (save) optHistTableCaption = input.value.slice(0, 120)
		updateHistoryTable() // redraws the cell, dropping the input with it
	}
	input.addEventListener("blur", function () { finish(true) })
	input.addEventListener("keydown", function (e) {
		if (e.key === "Enter") { e.preventDefault(); finish(true) }
		else if (e.key === "Escape") { e.preventDefault(); finish(false) }
		e.stopPropagation() // the page has global key handlers on the phrase box
	})
}

$(document).ready(function () {
	$("body").on("click", ".mP", function (e) {
		captionStartEdit(this)
	})
})

function conf_CFC() { // Rain Follows Cipher
	optCoderainFollowCipher = !optCoderainFollowCipher
}

function create_NumCalc() { // Number Calculation
	var o = ""
	var fullNumCalcState = ''; var redNumCalcState = ''; var offNumCalcState = '';
	if (optNumCalcMethod == 1) { fullNumCalcState = 'checked' }
	else if (optNumCalcMethod == 2) { redNumCalcState = 'checked' }
	else if (optNumCalcMethod == 0) { offNumCalcState = 'checked' }
	// one labelled row rather than a three-column table, so the Matches panel
	// stays short enough to fit a laptop screen; ids and handlers unchanged
	o += '<div class="matchOptRow"><span class="matchOptRowLabel">Numbers</span><span class="matchOptRowChoices">'
	o += '<label class="chkLabel matchOptChoice"><input type="checkbox" id="chkbox_fullNumCalc" onclick="conf_NumCalc(1)" '+fullNumCalcState+'><span class="custChkBox"></span>Full</label>'
	o += '<label class="chkLabel matchOptChoice"><input type="checkbox" id="chkbox_redNumCalc" onclick="conf_NumCalc(2)" '+redNumCalcState+'><span class="custChkBox"></span>Reduced</label>'
	o += '<label class="chkLabel matchOptChoice"><input type="checkbox" id="chkbox_offNumCalc" onclick="conf_NumCalc(0)" '+offNumCalcState+'><span class="custChkBox"></span>Off</label>'
	o += '</span></div>'
	return o
}
function conf_NumCalc(mode) { // Number Calculation
	optNumCalcMethod = mode
	if (mode == 1) {
		document.getElementById("chkbox_fullNumCalc").checked = true
		document.getElementById("chkbox_redNumCalc").checked = false
		document.getElementById("chkbox_offNumCalc").checked = false
	} else if (mode == 2) {
		document.getElementById("chkbox_redNumCalc").checked = true
		document.getElementById("chkbox_fullNumCalc").checked = false
		document.getElementById("chkbox_offNumCalc").checked = false
	} else if (mode == 0) {
		document.getElementById("chkbox_offNumCalc").checked = true
		document.getElementById("chkbox_fullNumCalc").checked = false
		document.getElementById("chkbox_redNumCalc").checked = false
	}
	updateWordBreakdown()
	updateTables()
}

function create_GemCalc() { // Gematria Calculation method
	var o = ""
	var subGemCalcState = ''; var multGemCalcState = ''; var multRevGemCalcState = '';
	if (optGemSubstitutionMode) { subGemCalcState = 'checked' }
	else if (optGemMultCharPos) { multGemCalcState = 'checked' }
	else if (optGemMultCharPosReverse) { multRevGemCalcState = 'checked' }
	// same compact row as create_NumCalc; ids and handlers unchanged
	o += '<div class="matchOptRow"><span class="matchOptRowLabel">Gematria</span><span class="matchOptRowChoices">'
	o += '<label class="chkLabel matchOptChoice"><input type="checkbox" id="chkbox_subGemCalc" onclick="conf_GemCalc(&quot;sub&quot;)" '+subGemCalcState+'><span class="custChkBox"></span>Regular</label>'
	o += '<label class="chkLabel matchOptChoice"><input type="checkbox" id="chkbox_multGemCalc" onclick="conf_GemCalc(&quot;mult&quot;)" '+multGemCalcState+'><span class="custChkBox"></span>Multiply</label>'
	o += '<label class="chkLabel matchOptChoice"><input type="checkbox" id="chkbox_multRevGemCalc" onclick="conf_GemCalc(&quot;multRev&quot;)" '+multRevGemCalcState+'><span class="custChkBox"></span>Rev. Mult.</label>'
	o += '</span></div>'
	return o
}
function conf_GemCalc(mode) { // Gematria Calculation
	if (mode == "sub") {
		document.getElementById("chkbox_subGemCalc").checked = true
		document.getElementById("chkbox_multGemCalc").checked = false
		document.getElementById("chkbox_multRevGemCalc").checked = false
		optGemSubstitutionMode = true
		optGemMultCharPos = false
		optGemMultCharPosReverse = false
	} else if (mode == "mult") {
		document.getElementById("chkbox_subGemCalc").checked = false
		document.getElementById("chkbox_multGemCalc").checked = true
		document.getElementById("chkbox_multRevGemCalc").checked = false
		optGemSubstitutionMode = false
		optGemMultCharPos = true
		optGemMultCharPosReverse = false
	} else if (mode == "multRev") {
		document.getElementById("chkbox_subGemCalc").checked = false
		document.getElementById("chkbox_multGemCalc").checked = false
		document.getElementById("chkbox_multRevGemCalc").checked = true
		optGemSubstitutionMode = false
		optGemMultCharPos = false
		optGemMultCharPosReverse = true
	}
	updateWordBreakdown()
	updateTables()
}

// ========================== Export Menu ===========================

// Cyphers platform: grouped by what you get, one emoji per group and two short
// buttons per row - the group's heading says what kind of thing each is.
// Picture size sits on top, since it applies to every picture. GIF and Video
// are the share icon's two (the same functions, so they run the same way).
// Settings JS and the database options came over from the old Options menu;
// the database options open under the Files group. Every button keeps its
// id, so the right-click menu and the code that shows the database buttons
// still find them. Print Astrology Chart left: the calculator has no
// Astrology tab to print from any more (its handler stays, unused).
function createExportMenu() {
	var o = document.getElementById("calcOptionsPanel").innerHTML

	var SWCstate = ""
	if (optLoadUserHistCiphers) SWCstate = "checked"

	o += '<div class="dropdown" id="exportTab">'
	o += '<button class="dropbtn">Export</button>'
	o += '<div class="dropdown-content calmMenu exportSlim">'

	o += '<div class="calmSize"><span>Picture size</span><input id="iScaleBox" onchange="conf_iScale()" type="text" value="'+optImageScale.toFixed(1)+'" title="1.0 is the usual size; 2.0 is twice as sharp" aria-label="Picture size"></div>'

	o += '<div class="calmLbl">&#128202; Tables &amp; charts</div>'
	o += '<div class="calmPair">'
	o += '<input id="btn-print-cipher-png" class="intBtn" type="button" value="Chart" title="Print the Cyphers chart">'
	o += '<input id="btn-print-history-png" class="intBtn" type="button" value="Table" title="Print the history table">'
	o += '<input id="btn-print-word-break-png" class="intBtn" type="button" value="Breakdown" title="Print the word breakdown">'
	o += '<input id="btn-print-breakdown-details-png" class="intBtn" type="button" value="Card" title="Print the Cyphers card">'
	o += '</div>'

	o += '<div class="calmLbl">&#127902;&#65039; GIF &amp; video</div>'
	o += '<div class="calmPair">'
	o += '<input id="btn-export-gif" class="intBtn" type="button" value="GIF" title="The history table over the code rain, moving, as a GIF" onclick="printHistoryGif()">'
	o += '<input id="btn-export-video" class="intBtn" type="button" value="Video" title="The history table over the code rain, as a video" onclick="printHistoryVideo()">'
	o += '</div>'

	o += '<div class="calmLbl">&#128290; Numbers &amp; dates</div>'
	o += '<div class="calmPair">'
	o += '<input id="btn-num-props-png" class="intBtn" type="button" value="Properties" title="Print the number properties">'
	o += '<input id="btn-date-calc-png" class="intBtn" type="button" value="Durations" title="Print the date durations">'
	o += '</div>'

	o += '<div class="calmLbl">&#128193; Files</div>'
	o += '<div class="calmPair">'
	o += '<input type="file" id="importFileDummy" style="display: none;">' // dummy item for file import
	o += '<label for="importFileDummy" class="intBtn" title="Import a phrase list (TXT), a history (CSV), matches or a settings file">Import</label>'
	o += '<input type="file" id="importFileDummyDict" style="display: none;">' // dummy item for file import
	o += '<label for="importFileDummyDict" class="intBtn" title="Make a database (TXT) from any text file">Database</label>'
	o += '<input id="btn-export-history-png" class="intBtn" type="button" value="History CSV" title="Export the history table (CSV)">'
	o += '<input id="btn-export-matches-txt" class="intBtn" type="button" value="Matches TXT" title="Export the matches in the history table (TXT)">'
	o += '<input id="btn-export-ciphers" class="intBtn" type="button" value="Settings JS" title="Export your settings and cyphers as a file (JS)">'
	o += '<button type="button" class="intBtn calmDbBtn" aria-expanded="false" title="Database options" onclick="calmDbToggle(this)">DB options <span class="calmChev" aria-hidden="true">&#9656;</span></button>'
	o += '<input id="btn-export-db-query" class="intBtn calmWide hideValue" type="button" value="DB query CSV" title="Export the database query (CSV)">' // export database query
	o += '</div>'

	// closed every time the menu is drawn; the database buttons keep their ids
	// so the code that un-hides them on a database load still finds them
	o += '<div class="calmDb">'
	o += '<div class="optionElement calmChk"><label class="chkLabel ciphCheckboxLabel2">Switch Ciphers (CSV)<input type="checkbox" id="chkbox_SWC" onclick="conf_SWC()" '+SWCstate+'><span class="custChkBox"></span></label></div>'
	o += '<div class="calmSize"><span>Phrases on DB page</span><input id="dbPageItemsBox" onchange="conf_DPI()" type="text" value="'+dbPageItems+'"></div>'
	o += '<div class="calmSize"><span>Scroll DB by lines</span><input id="dbScrollItemsBox" onchange="conf_DSI()" type="text" value="'+dbScrollItems+'"></div>'
	o += '<div class="calmList">'
	o += '<input id="clearDBqueryBtn" class="intBtn hideValue" type="button" value="Clear DB Query" onclick="clearDatabaseQueryTable()">'
	o += '<input id="unloadDBBtn" class="intBtn hideValue" type="button" value="Unload Database" onclick="unloadDatabase()">'
	o += '</div>'
	o += '</div>'

	o += '</div></div>'
	document.getElementById("calcOptionsPanel").innerHTML = o
}

// Export's database options, opened under the Files group
function calmDbToggle(btn) {
	var box = btn.parentNode.nextElementSibling
	if (box === null) return
	var open = box.classList.toggle("calmDbOpen")
	btn.classList.toggle("calmDbBtnOn", open)
	btn.setAttribute("aria-expanded", open ? "true" : "false")
}
function conf_iScale() { // image scale
	var element = document.getElementById("iScaleBox")
	var v = Number(Number(element.value).toFixed(1)) // 1.0
	// not a number, zero or negative would hand html2canvas a scale it cannot
	// draw at - keep the last good value and show it again
	if (!(v > 0) || v > 5) { element.value = optImageScale.toFixed(1); return }
	optImageScale = v
}
// The HTML exports (charts, tables, breakdowns, card, dates) have always been
// drawn at 2x. The Image scale box multiplies that, so its default of 1.0
// leaves them exactly as they were - before, it only reached Number Properties.
function exportImageScale() {
	return 2.0 * ((optImageScale > 0) ? optImageScale : 1)
}

// ========================= Color Functions ========================

// Top-level Find Matches tab. Clicking the tab itself runs the search; hovering
// opens the dropdown. Cyphers platform: one short panel, no section titles,
// thin lines between its three parts - the search (Find Matches in green,
// Reset beside it, Cross / Same cipher as one joined bar since one of the two
// is always on, Show only matching), what goes in (Numerology mode, New
// phrases first, Enter as words), and how it is counted (Numbers, Gematria).
// Clear History left: the row's Clear and the table's own x do it. Every
// control keeps its id and handler; the joined bars are the same checkboxes
// drawn as segments (platform.css .calmMenu).
function createFindMatchesMenu() {
	var o = document.getElementById("calcOptionsPanel").innerHTML

	var CCMstate = ""; var SCMstate = ""; var SOMstate = ""; var NMDstate = ""; var NPGFstate = "";
	if (optNewPhrasesGoFirst) NPGFstate = "checked"
	if (optNumerologyMode) NMDstate = "checked"
	if (optFiltCrossCipherMatch) CCMstate = "checked"
	if (optFiltSameCipherMatch) SCMstate = "checked"
	if (optShowOnlyMatching) SOMstate = "checked"

	o += '<div class="dropdown">'
	o += '<button class="dropbtn findMatchesTab" onclick="findMatchesFlash(this);updateHistoryTableAutoHlt()"><span class="labFull">Match</span><span class="labShort">Match</span></button>'
	o += '<div class="dropdown-content findMatchesContent calmMenu matchSlim" style="left: -75px;">'

	// the explicit button runs exactly what the tab runs
	o += '<div class="calmRow">'
	o += '<input class="intBtn calmGo" type="button" value="Find Matches" onclick="findMatchesFlash(this);updateHistoryTableAutoHlt()">'
	o += '<input class="intBtn calmReset" type="button" value="&#8634; Reset" title="Undo the match sort" onclick="clearHistMatchSort()">'
	o += '</div>'
	o += '<div class="calmSeg calmSegTop">'
	o += '<label class="calmSegOpt">Cross cipher<input type="checkbox" id="chkbox_CCM" onclick="conf_CCM()" '+CCMstate+'></label>'
	o += '<label class="calmSegOpt">Same cipher<input type="checkbox" id="chkbox_SCM" onclick="conf_SCM()" '+SCMstate+'></label>'
	o += '</div>'
	o += '<div class="optionElement calmChk calmChkGap"><label class="chkLabel ciphCheckboxLabel2">Show only matching<input type="checkbox" id="chkbox_SOM" onclick="conf_SOM()" '+SOMstate+'><span class="custChkBox"></span></label></div>'

	o += '<div class="calmDiv"></div>'
	o += '<div class="optionElement calmChk"><label class="chkLabel ciphCheckboxLabel2">Numerology mode<input type="checkbox" id="chkbox_NMD" onclick="conf_NMD()" '+NMDstate+'><span class="custChkBox"></span></label></div>'
	// it decides where a phrase lands in the table these options sort
	o += '<div class="optionElement calmChk"><label class="chkLabel ciphCheckboxLabel2">New phrases first<input type="checkbox" id="chkbox_NPGF" onclick="conf_NPGF()" '+NPGFstate+'><span class="custChkBox"></span></label></div>'
	o += '<div class="enterAsWordsRow">'
	o += '<input class="intBtn" type="button" value="Enter as words" onclick="enterPhraseAsWords()">'
	o += create_PL() // word limit, same row
	o += '</div>'

	o += '<div class="calmDiv"></div>'
	o += create_NumCalc() // Number Calculation
	o += create_GemCalc() // Gematria Calculation

	o += '</div></div>'
	document.getElementById("calcOptionsPanel").innerHTML = o
}

// Background on/off, rendered as the last item in the nav row. It lives inline
// rather than absolutely positioned because the nav is centred and spans the
// full width, so a floating button collides with it at most window sizes.
function createBgToggleButton() {
	var o = document.getElementById("calcOptionsPanel").innerHTML
	// Wrapped in a dropdown so hovering reveals the density/speed sliders while
	// clicking still cycles the style. Label and state class come from
	// coderain.js so all four states stay in sync.
	o += '<div class="dropdown rainTuneDropdown">'
	o += '<button id="bgToggleBtn" class="dropbtn bgToggleBtn" onclick="toggleCodeRainBtn()">'+coderainStateLabel()+'</button>'
	o += '<div class="dropdown-content rainTuneContent">'+coderainIntensityPanel()+'</div>'
	o += '</div>'
	document.getElementById("calcOptionsPanel").innerHTML = o
	updateCodeRainToggleBtn() // applies the state class and tooltip
}

// Features holds the calculator's occasional tools rather than a tab each.
// Cyphers platform: Astrology, the Numogram and Random phrase left it (the
// site has its own Astrology and Numogram pages), and the Master Decoder
// moved to the Researcher pack on the site's bar, which opens it here
// (/?open=masterdecoder, platform.js). Date Calc stays.
function createFeaturesMenu() {
	var o = document.getElementById("calcOptionsPanel").innerHTML
	o += '<div class="dropdown" id="featuresTab">'
	o += '<button class="dropbtn">Features</button>'
	o += '<div class="dropdown-content">'
	o += '<input class="intBtn" type="button" value="&#128197; Date Calc" onclick="toggleDateCalcMenu()">'
	o += '</div>'
	o += '</div>'
	document.getElementById("calcOptionsPanel").innerHTML = o
}

// Sign in / register, or the signed-in user, as the last item in the nav row.
// auth-ui.js fills this in; if the auth scripts are not loaded the container is
// simply left empty, so the calculator still works on its own.
// Profile tab, sits after About. Account features live here; signed-out
// visitors get a sign-in prompt rather than a broken panel.
// No nav button of its own any more: when signed in, your display name at the
// end of the row is what opens this panel, so the name and the account
// settings behind it are the same control rather than two beside each other.
// Signed-out visitors already have Login and Register there saying the same
// thing, so nothing is lost. See renderAuthNav() in auth-ui.js.
function createProfileMenu() {
	return
}

function createAuthNavArea() {
	var o = document.getElementById("calcOptionsPanel").innerHTML
	o += '<span id="histSyncStatus" class="histSyncStatus hideValue"></span>'
	o += '<span id="authNavArea"></span>'
	document.getElementById("calcOptionsPanel").innerHTML = o
	if (typeof histSyncStatusEl !== "undefined") histSyncStatusEl = null // re-resolve after rebuild
	if (typeof renderAuthNav === "function") renderAuthNav()
}

function create_PL() { // Enter As Words phrase limit
	var o = ""
	o += '<span class="enterAsWordsLimit">'
	o += '<span class="optionTableLabel">limit</span><input id="phrLimitBox" onchange="conf_PL()" type="text" value="'+optPhraseLimit+'">'
	o += '</span>'
	return o
}
function conf_PL() {
	var pLimit = document.getElementById("phrLimitBox")
	optPhraseLimit = Number(pLimit.value)
}

// Colour controls, drawn as a list and an editor (Cyphers platform, 16 Dec
// 2026): pick a cypher - or the whole calculator's
// interface, font or code rain - on the left, slide its colour on the right.
// Every number box keeps its old id and handler (sliderHue3, globalSliderHue,
// interfaceHueSlider ...), so resetColorControls, populateColorValues and the
// picker still find them; a slider beside each box only moves that box.
var colCtrlSel = null // what the editor shows: a cipher index, or "all", "ui", "font", "rain"

function toggleColorControlsMenu(redraw = false) { // display control menu to adjust each cipher
	if (!colorControlsMenuOpened || redraw) {

		if (!redraw) {
			closeAllOpenedMenus()
		} else {
			document.getElementById("colorControlsMenuArea").innerHTML = "" // clear previous layout
		}

		colorControlsMenuOpened = true

		// keep the pick across redraws, else the first cypher that is on
		if (colCtrlSel === null || (typeof colCtrlSel === "number" && (typeof cipherList[colCtrlSel] === "undefined" || !cipherList[colCtrlSel].enabled))) {
			colCtrlSel = "all"
			for (var n = 0; n < cipherList.length; n++) { if (cipherList[n].enabled) { colCtrlSel = n; break } }
		}

		var o = '<div class="colorControlsBG calcTool ccTool">'
		o += '<input class="closeMenuBtn" type="button" value="&#215;" onclick="closeAllOpenedMenus()">'
		o += '<div class="ctTitle">Colour controls</div>'
		o += '<div class="ctSub">Pick something on the left, then slide its colour. Every change shows straight away.</div>'

		o += '<div class="ccGrid"><div class="ccList">'
		o += '<div class="ccGrp">Cyphers on</div>'
		for (i = 0; i < cipherList.length; i++) {
			if (cipherList[i].enabled) {
				o += '<button type="button" class="ccRow" data-cc="'+i+'" onclick="colCtrlPick('+i+')"><span class="ccDot" id="ccDot'+i+'"></span><span class="ccName">'+cipherList[i].cipherName+'</span><span class="ccEdited" id="ccEd'+i+'"></span></button>'
			}
		}
		o += '<div class="ccGrp ccGrpGap">The whole calculator</div>'
		var whole = [["all", "All cyphers at once"], ["ui", "Interface"], ["font", "Font and outline"], ["rain", "Code rain"]]
		for (var w = 0; w < whole.length; w++) {
			o += '<button type="button" class="ccRow" data-cc="'+whole[w][0]+'" onclick="colCtrlPick(&quot;'+whole[w][0]+'&quot;)"><span class="ccDot" id="ccDot_'+whole[w][0]+'"></span><span class="ccName">'+whole[w][1]+'</span><span class="ccEdited" id="ccEd_'+whole[w][0]+'"></span></button>'
		}
		o += '</div><div class="ccEd" id="ccEditor"></div></div>'

		// the results table: Two Columns and Colored Ciphers, with plain names
		o += '<div class="ctHead">The results table</div>'
		o += '<div class="ccTable">'
		o += '<div class="ctInline"><span class="ctLbl">Cyphers across</span><div class="calmSeg ctSeg">'
		o += '<button type="button" class="calmSegOpt"'+(optForceTwoColumnLayout ? '' : ' aria-pressed="true"')+' onclick="if (optForceTwoColumnLayout) forceTwoColumnLayout()">Four</button>'
		o += '<button type="button" class="calmSegOpt"'+(optForceTwoColumnLayout ? ' aria-pressed="true"' : '')+' onclick="if (!optForceTwoColumnLayout) forceTwoColumnLayout()">Two</button>'
		o += '</div></div>'
		o += '<label class="ctSw"><input type="checkbox" id="chkbox_colCiphers"'+(optColoredCiphers ? ' checked' : '')+' onclick="toggleColoredCiphers()"><i></i>Names in colour</label>'
		o += '<input id="resetColorsButton" class="intBtn ctBtn" type="button" value="Reset all colours" onclick="resetColorControls()">'
		o += '</div>'

		o += '</div>' // colorControlsBG

		document.getElementById("colorControlsMenuArea").innerHTML += o
		colCtrlDrawEditor()
		populateColorValues() // update values for controls
		colCtrlSync()
	} else {
		document.getElementById("colorControlsMenuArea").innerHTML = "" // clear
		colorControlsMenuOpened = false
	}
}

function colCtrlPick(key) {
	colCtrlSel = key
	colCtrlDrawEditor()
	populateColorValues()
	colCtrlSync()
}

// one slider and its number box; the box keeps the original id, min, max and handler
function colCtrlSlider(label, id, val, num, rng, handler) {
	var o = '<div class="ccSl"><span class="ccK">'+label+'</span>'
	o += '<input type="range" class="ccRange" data-for="'+id+'" min="'+rng[0]+'" max="'+rng[1]+'" step="'+rng[2]+'" value="'+val+'" oninput="colCtrlRange(this)" aria-label="'+label+'">'
	o += '<input type="number" class="colSlider ccNum" id="'+id+'" step="'+num[2]+'" min="'+num[0]+'" max="'+num[1]+'" value="'+val+'" oninput="'+handler+';colCtrlSync()" aria-label="'+label+'">'
	o += '</div>'
	return o
}

function colCtrlDrawEditor() {
	var ed = document.getElementById("ccEditor")
	if (ed === null) return
	var k = colCtrlSel, o = '', q = '&quot;'
	var top = function (swatch, name, meta) {
		return '<div class="ccTop">'+swatch+'<div class="ccTopText"><div class="ccTopName">'+name+'</div><div class="ccTopMeta">'+meta+'</div></div><span class="ccHex" id="ccHex"></span></div>'
	}
	if (typeof k === "number") {
		var c = cipherList[k]
		o += top('<label class="ccBig ccBigPick" id="ccBigDot" title="Pick any colour"><input type="color" class="cipherSwatch" id="cipherSwatch'+k+'" value="'+hslToHex(c.H, c.S, c.L)+'" oninput="setCipherColorFromPicker('+k+', this.value);colCtrlSync()"></label>', c.cipherName, 'Tap the circle to pick any colour')
		o += colCtrlSlider('Hue', 'sliderHue'+k, chkboxColors[k].H, [-360, 360, 2], [-180, 180, 1], 'changeCipherColors('+q+'sliderHue'+k+q+', '+q+'Hue'+q+', '+k+')')
		o += colCtrlSlider('Saturation', 'sliderSaturation'+k, chkboxColors[k].S, [-100, 100, 1], [-100, 100, 1], 'changeCipherColors('+q+'sliderSaturation'+k+q+', '+q+'Saturation'+q+', '+k+')')
		o += colCtrlSlider('Lightness', 'sliderLightness'+k, chkboxColors[k].L, [-100, 100, 1], [-100, 100, 1], 'changeCipherColors('+q+'sliderLightness'+k+q+', '+q+'Lightness'+q+', '+k+')')
	} else if (k === "all") {
		o += top('<span class="ccBig ccBigAll" id="ccBigDot"></span>', 'All cyphers at once', 'Shifts every cypher together, on top of their own changes')
		o += colCtrlSlider('Hue', 'globalSliderHue', globColors.H, [-360, 360, 2], [-180, 180, 1], 'changeCipherColors('+q+'globalSliderHue'+q+', '+q+'Hue'+q+')')
		o += colCtrlSlider('Saturation', 'globalSliderSaturation', globColors.S, [-100, 100, 1], [-100, 100, 1], 'changeCipherColors('+q+'globalSliderSaturation'+q+', '+q+'Saturation'+q+')')
		o += colCtrlSlider('Lightness', 'globalSliderLightness', globColors.L, [-100, 100, 1], [-100, 100, 1], 'changeCipherColors('+q+'globalSliderLightness'+q+', '+q+'Lightness'+q+')')
	} else if (k === "ui") {
		o += top('<span class="ccBig" id="ccBigDot"></span>', 'Interface', 'Panels, buttons and boxes')
		o += colCtrlSlider('Hue', 'interfaceHueSlider', interfaceHue, [0, 359, 1], [0, 359, 1], 'updateInterfaceHue()')
		o += colCtrlSlider('Saturation', 'interfaceSatSlider', interfaceSat, [0, 10, 0.1], [0, 3, 0.05], 'updateInterfaceSat()')
		o += colCtrlSlider('Lightness', 'interfaceLitSlider', interfaceLit, [0, 10, 0.01], [0, 3, 0.01], 'updateInterfaceLit()')
	} else if (k === "font") {
		o += top('<span class="ccBig" id="ccBigDot"></span>', 'Font and outline', 'Text and the lines around boxes')
		o += colCtrlSlider('Hue', 'fontHueSlider', fontHue, [0, 359, 1], [0, 359, 1], 'updateFontHue()')
		o += colCtrlSlider('Saturation', 'fontSatSlider', fontSat, [0, 1, 0.01], [0, 1, 0.01], 'updateFontSat()')
		o += colCtrlSlider('Lightness', 'fontLitSlider', fontLit, [0, 10, 0.01], [0, 3, 0.01], 'updateFontLit()')
	} else if (k === "rain") {
		o += top('<span class="ccBig" id="ccBigDot"></span>', 'Code rain', 'The falling characters behind the calculator')
		o += colCtrlSlider('Hue', 'coderainHueSlider', coderainHue, [0, 359, 1], [0, 359, 1], 'updateCoderainHue()')
		o += colCtrlSlider('Saturation', 'coderainSatSlider', coderainSat, [0, 1, 0.01], [0, 1, 0.01], 'updateCoderainSat()')
		o += colCtrlSlider('Lightness', 'coderainLitSlider', coderainLit, [0, 1, 0.01], [0, 1, 0.01], 'updateCoderainLit()')
	}
	o += '<div class="ccFoot"><button type="button" class="ctLink" onclick="colCtrlResetOne()">Reset '+(typeof k === "number" ? 'this cypher' : 'this')+'</button><span class="ccHint">Tap a number to type it exactly</span></div>'
	ed.innerHTML = o
}

// a slider moved: write its number box and run that box's own handler
function colCtrlRange(r) {
	var box = document.getElementById(r.getAttribute("data-for"))
	if (box === null) return
	box.value = r.value
	box.dispatchEvent(new Event("input"))
}

function colCtrlHue(h) { return ((Math.round(h) % 360) + 360) % 360 }
function colCtrlHsl(h, s, l) { return 'hsl('+colCtrlHue(h)+' '+clampNum(Math.round(s), 0, 100)+'% '+clampNum(Math.round(l), 0, 100)+'%)' }
function colCtrlRainbow(s, l, from, span) {
	var st = []
	for (var a = 0; a <= 6; a++) st.push(colCtrlHsl(from + span * a / 6, s, l))
	return 'linear-gradient(90deg,'+st.join(',')+')'
}

// the colours the whole-calculator settings make, as the stylesheet builds them
function colCtrlWholeColour(k) {
	if (k === "ui") return colCtrlHsl(interfaceHue, 20 * interfaceSat, 30 * interfaceLit)
	if (k === "font") return colCtrlHsl(fontHue, 100 * fontSat, 92 * fontLit)
	if (k === "rain") return colCtrlHsl(coderainHue, 100 * coderainSat, 100 * coderainLit)
	return ''
}

// bring the dots, sliders, tracks and labels in line with the values
function colCtrlSync() {
	if (!colorControlsMenuOpened) return
	var i, el, k = colCtrlSel, on = []
	for (i = 0; i < cipherList.length; i++) {
		if (!cipherList[i].enabled) continue
		on.push(colCtrlHsl(cipherList[i].H, cipherList[i].S, cipherList[i].L))
		el = document.getElementById("ccDot"+i); if (el !== null) el.style.background = on[on.length - 1]
		el = document.getElementById("ccEd"+i)
		if (el !== null && typeof chkboxColors[i] !== "undefined") {
			var d = chkboxColors[i], t = ''
			if (d.H && !d.S && !d.L) t = (d.H > 0 ? '+' : '')+d.H+'°'
			else if (d.H || d.S || d.L) t = 'edited'
			el.textContent = t
		}
	}
	var allDot = on.length ? 'conic-gradient('+on.slice(0, 6).concat(on[0]).join(',')+')' : 'var(--btn-bg-accent)'
	el = document.getElementById("ccDot_all"); if (el !== null) el.style.background = allDot
	el = document.getElementById("ccEd_all"); if (el !== null) el.textContent = (globColors.H || globColors.S || globColors.L) ? 'edited' : ''
	var whole = ["ui", "font", "rain"]
	for (var w = 0; w < whole.length; w++) {
		el = document.getElementById("ccDot_"+whole[w]); if (el !== null) el.style.background = colCtrlWholeColour(whole[w])
	}
	var rows = document.querySelectorAll(".ccTool .ccRow")
	for (i = 0; i < rows.length; i++) rows[i].classList.toggle("ccSel", rows[i].getAttribute("data-cc") === String(k))

	// sliders follow their number boxes; tracks show the colour each spot gives
	var ranges = document.querySelectorAll(".ccTool .ccRange"), H, S, L, base
	if (typeof k === "number") {
		var c = cipherList[k]
		base = { H: origColors[k].H + globColors.H, S: origColors[k].S + globColors.S, L: origColors[k].L + globColors.L }
		H = c.H; S = c.S; L = c.L
		el = document.getElementById("ccHex"); if (el !== null) el.textContent = hslToHex(H, S, L).toUpperCase()
		el = document.getElementById("ccBigDot"); if (el !== null) el.style.background = colCtrlHsl(H, S, L)
		var tracks = [
			colCtrlRainbow(S, L, base.H - 180, 360), // offset -180..180 from the base hue
			'linear-gradient(90deg,'+colCtrlHsl(H, base.S - 100, L)+','+colCtrlHsl(H, base.S, L)+','+colCtrlHsl(H, base.S + 100, L)+')',
			'linear-gradient(90deg,'+colCtrlHsl(H, S, base.L - 100)+','+colCtrlHsl(H, S, base.L)+','+colCtrlHsl(H, S, base.L + 100)+')'
		]
		for (i = 0; i < ranges.length; i++) ranges[i].style.setProperty("--ccTrack", tracks[i])
	} else if (k === "all") {
		el = document.getElementById("ccBigDot"); if (el !== null) el.style.background = allDot
		el = document.getElementById("ccHex"); if (el !== null) el.textContent = ''
		var gt = [colCtrlRainbow(60, 65, -180, 360), 'linear-gradient(90deg,hsl(50 0% 62%),hsl(50 60% 62%),hsl(50 100% 55%))', 'linear-gradient(90deg,#0d0d0d,hsl(50 60% 62%),#fff)']
		for (i = 0; i < ranges.length; i++) ranges[i].style.setProperty("--ccTrack", gt[i])
	} else {
		var col = colCtrlWholeColour(k)
		el = document.getElementById("ccBigDot"); if (el !== null) el.style.background = col
		el = document.getElementById("ccHex"); if (el !== null) el.textContent = ''
		var hue = (k === "ui") ? interfaceHue : (k === "font") ? fontHue : coderainHue
		var wt = [colCtrlRainbow(55, 55, 0, 360), 'linear-gradient(90deg,'+colCtrlHsl(hue, 0, 55)+','+colCtrlHsl(hue, 100, 55)+')', 'linear-gradient(90deg,#0d0d0d,'+colCtrlHsl(hue, 55, 55)+',#fff)']
		for (i = 0; i < ranges.length; i++) ranges[i].style.setProperty("--ccTrack", wt[i])
	}
	for (i = 0; i < ranges.length; i++) {
		var box = document.getElementById(ranges[i].getAttribute("data-for"))
		if (box === null) continue
		var v = Number(box.value)
		if (Number(ranges[i].min) < 0 && Number(ranges[i].max) === 180) v = ((v + 180) % 360 + 360) % 360 - 180 // a hue shift: show it as -180..180
		ranges[i].value = v
	}
}

// put back only what the editor is showing
function colCtrlResetOne() {
	var k = colCtrlSel
	if (typeof k === "number") {
		changeCipherColors(0, "Hue", k); changeCipherColors(0, "Saturation", k); changeCipherColors(0, "Lightness", k)
	} else if (k === "all") {
		changeCipherColors(0, "Hue"); changeCipherColors(0, "Saturation"); changeCipherColors(0, "Lightness")
	} else if (k === "ui") {
		interfaceHue = interfaceHueDefault; interfaceSat = interfaceSatDefault; interfaceLit = interfaceLitDefault
	} else if (k === "font") {
		fontHue = fontHueDefault; fontSat = fontSatDefault; fontLit = fontLitDefault
	} else if (k === "rain") {
		coderainHue = coderainHueDefault; coderainSat = coderainSatDefault; coderainLit = coderainLitDefault
	}
	colCtrlDrawEditor() // number boxes rebuilt from the values above
	if (k === "ui") { updateInterfaceHue(); updateInterfaceSat(); updateInterfaceLit() }
	if (k === "font") { updateFontHue(); updateFontSat(); updateFontLit() }
	if (k === "rain") { updateCoderainHue(); updateCoderainSat(); updateCoderainLit() }
	populateColorValues()
	colCtrlSync()
}

function forceTwoColumnLayout() {
	optForceTwoColumnLayout = !optForceTwoColumnLayout
	configureCalcInterface()
	updateTables()
}

function toggleColoredCiphers() {
	optColoredCiphers = !optColoredCiphers
	updateTables()
}

function updateInterfaceColor(firstrun = false) { // change interface color
	updateInterfaceHue(firstrun)
	updateInterfaceSat(firstrun)
	updateInterfaceLit(firstrun)
	updateFontHue(firstrun)
	updateFontSat(firstrun)
	updateFontLit(firstrun)
	updateCoderainHue(firstrun)
	updateCoderainSat(firstrun)
	updateCoderainLit(firstrun)
}

function updateInterfaceHue(firstrun = false) { // change interface hue
	// update hue from slider if element exists
	if (document.getElementById("interfaceHueSlider") !== null) interfaceHue = document.getElementById("interfaceHueSlider").value
	var root = document.documentElement
	root.style.setProperty("--global-hue", interfaceHue.toString()) // update :root CSS variable
	if (firstrun) interfaceHueDefault = interfaceHue // set default color for reset
}
function updateInterfaceSat(firstrun = false) { // change interface saturation
	// update saturation from slider if element exists
	if (document.getElementById("interfaceSatSlider") !== null) interfaceSat = document.getElementById("interfaceSatSlider").value
	var root = document.documentElement
	root.style.setProperty("--global-sat", interfaceSat.toString()) // update :root CSS variable
	if (firstrun) interfaceSatDefault = interfaceSat // set default color for reset
}
function updateInterfaceLit(firstrun = false) { // change interface lightness
	// update lightness from slider if element exists
	if (document.getElementById("interfaceLitSlider") !== null) interfaceLit = document.getElementById("interfaceLitSlider").value
	var root = document.documentElement
	root.style.setProperty("--global-lit", interfaceLit.toString()) // update :root CSS variable
	if (firstrun) interfaceLitDefault = interfaceLit // set default color for reset
}

function updateFontHue(firstrun = false) { // change font and outline hue
	// update hue from slider if element exists
	if (document.getElementById("fontHueSlider") !== null) fontHue = document.getElementById("fontHueSlider").value
	var root = document.documentElement
	root.style.setProperty("--font-hue", fontHue.toString()) // update :root CSS variable
	if (firstrun) fontHueDefault = fontHue // set default color for reset
}
function updateFontSat(firstrun = false) { // change font and outline saturation
	// update saturation from slider if element exists
	if (document.getElementById("fontSatSlider") !== null) fontSat = document.getElementById("fontSatSlider").value
	var root = document.documentElement
	root.style.setProperty("--font-sat", fontSat.toString()) // update :root CSS variable
	if (firstrun) fontSatDefault = fontSat // set default color for reset
}
function updateFontLit(firstrun = false) { // change font and outline lightness
	// update lightness from slider if element exists
	if (document.getElementById("fontLitSlider") !== null) fontLit = document.getElementById("fontLitSlider").value
	var root = document.documentElement
	root.style.setProperty("--font-lit", fontLit.toString()) // update :root CSS variable
	if (firstrun) fontLitDefault = fontLit // set default color for reset
}

function updateCoderainHue(firstrun = false) { // change coderain hue
	// update hue from slider if element exists
	if (document.getElementById("coderainHueSlider") !== null) coderainHue = document.getElementById("coderainHueSlider").value
	if (firstrun) coderainHueDefault = coderainHue // set default color for reset
}
function updateCoderainSat(firstrun = false) { // change coderain saturation
	// update saturation from slider if element exists
	if (document.getElementById("coderainSatSlider") !== null) coderainSat = document.getElementById("coderainSatSlider").value
	if (firstrun) coderainSatDefault = coderainSat // set default color for reset
}
function updateCoderainLit(firstrun = false) { // change coderain lightness
	// update lightness from slider if element exists
	if (document.getElementById("coderainLitSlider") !== null) coderainLit = document.getElementById("coderainLitSlider").value
	if (firstrun) coderainLitDefault = coderainLit // set default color for reset
}

function updColorMenuLayout() {
	toggleColorControlsMenu(true) // flag to update layout
}

function initColorArrays() { // store original cipher colors and current modifier values
	origColors = []
	chkboxColors = []
	globColors = []
	var tmp = {}
	for (i = 0; i < cipherList.length; i++) {
		tmp = {H:cipherList[i].H, S:cipherList[i].S, L:cipherList[i].L}
		origColors.push(tmp)
		tmp = {H:0, S:0, L:0}
		chkboxColors.push(tmp) // individual controls
	}
	globColors = {H:0, S:0, L:0}
}

function resetColorControls() { // set all color controls to zero
	if (document.getElementById("globalSliderHue") !== null) document.getElementById("globalSliderHue").value = 0
	if (document.getElementById("globalSliderSaturation") !== null) document.getElementById("globalSliderSaturation").value = 0
	if (document.getElementById("globalSliderLightness") !== null) document.getElementById("globalSliderLightness").value = 0
	globColors = {H:0, S:0, L:0} // reset global color modifier

	// reset values for individual colors
	chkboxColors = []
	var tmp_H, tmp_S, tmp_L
	for (i = 0; i < cipherList.length; i++) {
		chkboxColors.push({H:0, S:0, L:0}) // create new object for each cipher
		tmp_H = document.getElementById("sliderHue"+i)
		tmp_S = document.getElementById("sliderSaturation"+i)
		tmp_L = document.getElementById("sliderLightness"+i)
		if (tmp_H !== null && tmp_S !== null && tmp_L !== null) { // if individual sliders are visible
			tmp_H.value = 0
			tmp_S.value = 0
			tmp_L.value = 0
		}
	}

	// update colors
	changeCipherColors(0, "Hue")
	changeCipherColors(0, "Saturation")
	changeCipherColors(0, "Lightness")

	interfaceHue = interfaceHueDefault // reset interface color
	interfaceSat = interfaceSatDefault
	interfaceLit = interfaceLitDefault
	if (document.getElementById("interfaceHueSlider") !== null) document.getElementById("interfaceHueSlider").value = interfaceHue
	if (document.getElementById("interfaceSatSlider") !== null) document.getElementById("interfaceSatSlider").value = interfaceSat
	if (document.getElementById("interfaceLitSlider") !== null) document.getElementById("interfaceLitSlider").value = interfaceLit

	fontHue = fontHueDefault // reset font and outline color
	fontSat = fontSatDefault
	fontLit = fontLitDefault
	if (document.getElementById("fontHueSlider") !== null) document.getElementById("fontHueSlider").value = fontHue
	if (document.getElementById("fontSatSlider") !== null) document.getElementById("fontSatSlider").value = fontSat
	if (document.getElementById("fontLitSlider") !== null) document.getElementById("fontLitSlider").value = fontLit
	updateInterfaceColor()

	updateTables() // update
}

function changeCipherColors(elem_id, col_mode, cipher_index) {
	var ciph_len, st_pos, cur_ciphColBox

	var curVal
	if (typeof elem_id == "number") {
		curVal = elem_id // if a number was passed instead of element id
	} else {
		curVal = Number(document.getElementById(elem_id).value) // current slider value
	}

	if (cipher_index == undefined) { // no cipher_index, change all colors
		ciph_len = cipherList.length
		st_pos = 0
	} else { // else change individual color
		ciph_len = cipher_index+1
		st_pos = cipher_index
	}
	for (i = st_pos; i < ciph_len; i++) {
		if (col_mode == "Hue") {
			if (cipher_index == undefined) { globColors.H = curVal } // update global value modified
			else { chkboxColors[i].H = curVal } // update individual cipher value
			cipherList[i].H = colFmt(origColors[i].H + chkboxColors[i].H + globColors.H,"H")
		} else if (col_mode == "Saturation") {
			if (cipher_index == undefined) { globColors.S = curVal }
			else { chkboxColors[i].S = curVal }
			cipherList[i].S = colFmt(origColors[i].S + chkboxColors[i].S + globColors.S,"S")
		} else if (col_mode == "Lightness") {
			if (cipher_index == undefined) { globColors.L = curVal }
			else { chkboxColors[i].L = curVal }
			cipherList[i].L = colFmt(origColors[i].L + chkboxColors[i].L + globColors.L,"L")
		}
		cur_ciphColBox = document.getElementById("cipherSwatch"+i) // live swatch for current color
		if (cur_ciphColBox !== null) cur_ciphColBox.value = hslToHex(cipherList[i].H, cipherList[i].S, cipherList[i].L)
	}
	updateTables(false) // update without redrawing color controls
	updateWordBreakdown() // update word/cipher breakdown table
}

// ---- Colour picker support ------------------------------------------
//
// Cipher colours are stored as offsets: final = origColors + chkboxColors +
// globColors. That is why the raw number boxes are hard to reason about, you
// are editing a delta and cannot see the result. These helpers let a swatch
// show the real colour and translate a picked colour back into the offset.

function hslToHex(h, s, l) {
	h = ((h % 360) + 360) % 360; s = clampNum(s, 0, 100) / 100; l = clampNum(l, 0, 100) / 100
	var c = (1 - Math.abs(2 * l - 1)) * s
	var x = c * (1 - Math.abs(((h / 60) % 2) - 1))
	var m = l - c / 2
	var r = 0, g = 0, b = 0
	if (h < 60) { r = c; g = x }
	else if (h < 120) { r = x; g = c }
	else if (h < 180) { g = c; b = x }
	else if (h < 240) { g = x; b = c }
	else if (h < 300) { r = x; b = c }
	else { r = c; b = x }
	function hx(v) { var n = Math.round((v + m) * 255); return ("0" + n.toString(16)).slice(-2) }
	return "#" + hx(r) + hx(g) + hx(b)
}

function hexToHsl(hex) {
	var r = parseInt(hex.substr(1, 2), 16) / 255
	var g = parseInt(hex.substr(3, 2), 16) / 255
	var b = parseInt(hex.substr(5, 2), 16) / 255
	var max = Math.max(r, g, b), min = Math.min(r, g, b)
	var h = 0, s = 0, l = (max + min) / 2
	var d = max - min
	if (d !== 0) {
		s = d / (1 - Math.abs(2 * l - 1))
		if (max === r) h = 60 * (((g - b) / d) % 6)
		else if (max === g) h = 60 * (((b - r) / d) + 2)
		else h = 60 * (((r - g) / d) + 4)
	}
	if (h < 0) h += 360
	return { H: Math.round(h), S: Math.round(s * 100), L: Math.round(l * 100) }
}

// Picked a colour for one cipher: store the delta that lands on it
function setCipherColorFromPicker(i, hex) {
	var target = hexToHsl(hex)
	chkboxColors[i].H = target.H - origColors[i].H - globColors.H
	chkboxColors[i].S = target.S - origColors[i].S - globColors.S
	chkboxColors[i].L = target.L - origColors[i].L - globColors.L

	cipherList[i].H = colFmt(origColors[i].H + chkboxColors[i].H + globColors.H, "H")
	cipherList[i].S = colFmt(origColors[i].S + chkboxColors[i].S + globColors.S, "S")
	cipherList[i].L = colFmt(origColors[i].L + chkboxColors[i].L + globColors.L, "L")

	syncCipherColorInputs(i)
	updateTables(false)
	updateWordBreakdown()
}

// keep the number boxes and the swatch showing the same thing
function syncCipherColorInputs(i) {
	var el
	el = document.getElementById("sliderHue" + i); if (el !== null) el.value = chkboxColors[i].H
	el = document.getElementById("sliderSaturation" + i); if (el !== null) el.value = chkboxColors[i].S
	el = document.getElementById("sliderLightness" + i); if (el !== null) el.value = chkboxColors[i].L
	el = document.getElementById("cipherSwatch" + i)
	if (el !== null) el.value = hslToHex(cipherList[i].H, cipherList[i].S, cipherList[i].L)
}

function colFmt(val, mode) { // normalize HSLA color values
	if (mode == "H") {
		if (val < 0) { val = val % 360 + 360 } // fix 0-360 range
		else { val = val % 360 }
	} else if (mode == "S") {
		val = clampNum(val, 0, 100)
	} else if (mode == "L") {
		val = clampNum(val, 0, 100)
	}
	return val
}

function clampNum(number, min, max) { // clamp number within specified range
	return Math.max(min, Math.min(number, max))
}

function colPad(val, last = false) { // padding for color values (monospace)
	val = String(val+"    ").substring(0,4)
	if (last) val = val.substring(0,val.length-1) // last value has no extra space
	return val
}

function populateColorValues() { // update color controls for each individual cipher
	var tmp_H, tmp_S, tmp_L, tmp_HSL
	for (i = 0; i < cipherList.length; i++) {
		tmp_H = document.getElementById("sliderHue"+i)
		tmp_S = document.getElementById("sliderSaturation"+i)
		tmp_L = document.getElementById("sliderLightness"+i)
		tmp_HSL = document.getElementById("cipherHSL"+i)
		if (tmp_H !== null) tmp_H.value = chkboxColors[i].H
		if (tmp_S !== null) tmp_S.value = chkboxColors[i].S
		if (tmp_L !== null) tmp_L.value = chkboxColors[i].L
		if (tmp_HSL !== null) tmp_HSL.value = colPad(cipherList[i].H)+colPad(cipherList[i].S)+colPad(cipherList[i].L,true)
	}
}

// ====================== Enabled Cipher Table ======================

function saveInitialCiphers() {
	if (cipherListSaved.length == 0) cipherListSaved = [...cipherList] // make a copy of initial ciphers to revert changes
}

function initCiphers(updDefCiph = true) { // list categories, define default (base) ciphers
	var c = ""
	cCat = [] // clear categories
	for (i = 0; i < cipherList.length; i++) {
		c = cipherList[i].cipherCategory
		if (cCat.indexOf(c) == -1) {
			if ( c !== "Extra" || (c == "Extra" && optShowExtraCiphers) ) cCat.push(c) // list categories (exclude Extra if not allowed)
		}
		if (cipherList[i].enabled && updDefCiph) defaultCipherArray.push(cipherList[i].cipherName) // update default ciphers
	}
	if (defaultCipherArraySaved.length == 0) defaultCipherArraySaved = [...defaultCipherArray] // copy of initial default ciphers
	initColorArrays()
}

// The base-4 the calculator ships with: Ordinal, Reduction, Reverse Ordinal,
// Reverse Reduction.
//
// Not defaultCipherArray, which initCiphers() rebuilds from whatever happens to
// be enabled - so restoring a workspace or loading a preset quietly redefined
// "Default" as that preset's own selection, and there was then no way back to
// the base-4 at all. The built-in snapshot still knows which ciphers shipped
// enabled, so that is what Default means.
function defaultCipherNames() {
	if (typeof builtinCipherArgs !== "undefined") {
		var names = []
		for (var i = 0; i < builtinCipherArgs.length; i++) {
			if (builtinCipherArgs[i][8] === true) names.push(builtinCipherArgs[i][0])
		}
		if (names.length) return names
	}
	if (defaultCipherArraySaved.length) return defaultCipherArraySaved
	return defaultCipherArray
}

function enableDefaultCiphers() {
	var ciphArr = defaultCipherNames()
	for (n = 0; n < cipherList.length; n++) {
		cur_chkbox = document.getElementById("cipher_chkbox"+n)
		if (ciphArr.indexOf(cipherList[n].cipherName) == -1) { // disable non-default ciphers
			cipherList[n].enabled = false // disable cipher
			if (cur_chkbox !== null) cur_chkbox.checked = false // update checkbox if present
		} else if (!cipherList[n].enabled) { // enable default cipher (if previously not active)
			cipherList[n].enabled = true // enable cipher
			if (cur_chkbox !== null) cur_chkbox.checked = true // update checkbox if present
		}
	}
	updateTables() // update
}

function enableAllCiphers() {
	prevCiphIndex = -1 // reset cipher selection
	var cur_chkbox
	for (i = 0; i < cipherList.length; i++) {
		if ( cipherList[i].cipherCategory !== "Extra" || (cipherList[i].cipherCategory == "Extra" && optShowExtraCiphers) ) { // if category is not Extra or is Extra ciphers allowed
			cur_chkbox = document.getElementById("cipher_chkbox"+i)
			cipherList[i].enabled = true
			if (cur_chkbox !== null) cur_chkbox.checked = true
		}
	}
	updateTables() // update
}

// The Cryptography ciphers are built on the English alphabet, so they answer to
// the same lowercase-"a" test as everything else here - but they substitute
// symbols rather than adding numbers up, so a run of them among the English
// totals is a column of glyphs with nothing to compare. They are picked
// deliberately from their own category instead.
// Categories All (EN) leaves out: every cipher of theirs takes the Latin
// letters too (so "has an a" let them in), but they are another language's
// alphabet - German, Spanish, Turkish and the rest, and Latin itself.
var notEnglishCategories = ["Cryptography", "Languages", "Latin", "Hebrew", "Greek"]
function enableAllEnglishCiphers() {
	prevCiphIndex = -1 // reset cipher selection
	var cur_chkbox
	for (i = 0; i < cipherList.length; i++) {
		if (notEnglishCategories.indexOf(cipherList[i].cipherCategory) > -1) continue
		if (cipherList[i].cipherCategory == "Extra" && optShowExtraCiphers && cipherList[i].cArr.indexOf(97) > -1) { // lowercase "a", "Extra" English ciphers only if allowed
			cur_chkbox = document.getElementById("cipher_chkbox"+i)
			cipherList[i].enabled = true
			if (cur_chkbox !== null) cur_chkbox.checked = true
		} else if (cipherList[i].cipherCategory !== "Extra" && cipherList[i].cArr.indexOf(97) > -1) { // lowercase "a", other cipher categories
			cur_chkbox = document.getElementById("cipher_chkbox"+i)
			cipherList[i].enabled = true
			if (cur_chkbox !== null) cur_chkbox.checked = true
		}
	}
	updateTables() // update
}

function disableAllCiphers() {
	prevCiphIndex = -1 // reset cipher selection
	var cur_chkbox
	for (i = 0; i < cipherList.length; i++) {
		cur_chkbox = document.getElementById("cipher_chkbox"+i)
		cipherList[i].enabled = false // if checkbox exists toggle state (next line)
		if (cur_chkbox !== null) cur_chkbox.checked = false
	}
	updateTables() // update
}

function toggleCipherCategory(ciph_cat) {
	prevCiphIndex = -1 // reset cipher selection
	var on_first = false
	for (i = 0; i < cipherList.length; i++) {
		if (cipherList[i].cipherCategory == ciph_cat && !cipherList[i].enabled) on_first = true // if one cipher is disabled
	}
	var cur_chkbox
	for (i = 0; i < cipherList.length; i++) {
		//console.log(cipherList[i].cipherCategory)
		if (cipherList[i].cipherCategory == ciph_cat) {
			cur_chkbox = document.getElementById("cipher_chkbox"+i)
			if (on_first) { // if one cipher is disabled, first enable all
				cipherList[i].enabled = true
				if (cur_chkbox !== null) cur_chkbox.checked = true
			} else { // if all ciphers are enabled, disable all
				cipherList[i].enabled = false
				if (cur_chkbox !== null) cur_chkbox.checked = false
			}
		}
	}
	updateTables() // update
}

function toggleCipher(c_id, chk = false) {
	prevCiphIndex = -1 // reset cipher selection
	cipherList[c_id].enabled = !cipherList[c_id].enabled // toggle true/false
	if (chk) { // toggle checkbox state
		cur_chkbox = document.getElementById("cipher_chkbox"+c_id);
		if (cur_chkbox !== null) cur_chkbox.checked = !cur_chkbox.checked; // update checkbox if visible
	}
	updateTables() // update
}

function updateTables(updColorLayout = true) {
	prevCiphIndex = -1 // reset cipher selection
	// Resolve the selected cipher once per redraw, not once per cipher.
	if (!cipherList.some(function (c) { return c.enabled && c.cipherName === breakCipher })) {
		var firstEnabled = cipherList.find(function (c) { return c.enabled })
		if (firstEnabled) breakCipher = firstEnabled.cipherName
	}
	if (colorControlsMenuOpened && updColorLayout) updColorMenuLayout() // update color controls if menu is opened
	if (encodingMenuOpened) toggleEncodingMenu(true) // update encoding menu
	updateEnabledCipherTable() // update enabled cipher table
	autoHistoryTableLayout() // use Compact History if necessary
	updateHistoryTable() // update history table
	updateWordBreakdown(breakCipher, true) // update word breakdown and choose first enabled cipher
}

function autoHistoryTableLayout() { // use Compact History
	if (enabledCiphCount > optCompactCiphCount) { compactHistoryTable = true } else { compactHistoryTable = false }
}

function updateEnabledCipherCount() {
	enabledCiphCount = 0 // number of enabled ciphers
	for (i = 0; i < cipherList.length; i++) { // count all enabled ciphers
		if (cipherList[i].enabled) enabledCiphCount++
	}
}

function sVal() {
	return document.getElementById("phraseBox").value.trim() // get value, remove spaces from both sides
}

function sValNoComments() {
	// get value, remove text inside [...], remove [ and ] (unfinished input), remove spaces from both sides
	return document.getElementById("phraseBox").value.replace(/\[.+\]/g, '').replace(/\[/g, '').replace(/\]/g, '').trim()
}

// 100% font size
// var chWidthArr = [["a",8.13],["b",9.28],["c",7.66],["d",9.28],["e",8.32],["f",4.8],["g",9.38],["h",9.26],["i",3.79],["j",3.86],["k",8.38],["l",3.79],["m",14.38],["n",9.26],["o",8.64],["p",9.28],["q",9.28],["r",5.48],["s",6.81],["t",5.46],["u",9.21],["v",7.49],["w",12.12],["x",7.51],["y",7.49],["z",7.09],["A",10.13],["B",10.3],["C",9.63],["D",11.23],["E",9.11],["F",8.64],["G",10.5],["H",11.04],["I",4.22],["J",6.98],["K",9.78],["L",8.08],["M",12.99],["N",11.04],["O",11.42],["P",9.68],["Q",11.42],["R",9.89],["S",8.45],["T",8.12],["U",10.76],["V",9.68],["W",15.31],["X",8.9],["Y",8.76],["Z",8.94],["1",5.03],["2",7.81],["3",7.71],["4",9.1],["5",7.74],["6",8.39],["7",8.13],["8",8.76],["9",8.39],["0",9.07],["-",5.25],["(",4.58],[")",4.6],[" ",3.66]]
// 95% font size
var chWidthArr = [["a",7.72],["b",8.82],["c",7.27],["d",8.82],["e",7.9],["f",4.57],["g",8.92],["h",8.8],["i",3.6],["j",3.67],["k",7.95],["l",3.6],["m",13.65],["n",8.8],["o",8.2],["p",8.82],["q",8.82],["r",5.2],["s",6.47],["t",5.19],["u",8.75],["v",7.12],["w",11.52],["x",7.13],["y",7.12],["z",6.73],["A",9.62],["B",9.78],["C",9.15],["D",10.67],["E",8.65],["F",8.2],["G",9.97],["H",10.48],["I",4],["J",6.63],["K",9.28],["L",7.67],["M",12.33],["N",10.48],["O",10.85],["P",9.2],["Q",10.85],["R",9.38],["S",8.02],["T",7.72],["U",10.22],["V",9.2],["W",14.55],["X",8.45],["Y",8.32],["Z",8.48],["1",4.78],["2",7.42],["3",7.32],["4",8.63],["5",7.35],["6",7.97],["7",7.72],["8",8.32],["9",7.97],["0",8.62],["-",4.98],["(",4.35],[")",4.37],[" ",3.66]]
var cipherCharWidths = new Map(chWidthArr)
function cipherLabelWidth(str) {
	var sum = 0
	for (var i = 0; i < str.length; i++) sum += cipherCharWidths.get(str[i]) || 0
	return sum
}

function calcCipherNameWidthPx(str) {
	var words = str.split(" "), widest = 0
	for (var i = 0; i < words.length; i++) widest = Math.max(widest, cipherLabelWidth(words[i]))
	return Math.max(74, Math.ceil(widest + 6))
}

function calcCipherNameHeightPx(str) {
	return Math.ceil(cipherLabelWidth(str) + 18)
}

function updateEnabledCipherTable() { // draws a table with phrase gematria for enabled ciphers (odd/even)
	document.getElementById("enabledCiphTable").innerHTML = "" // clear previous table
	
	prevCiphIndex = -1 // reset cipher selection
	updateEnabledCipherCount() // get number of enabled ciphers

	if (enabledCiphCount == 0) return // do not draw the table
	
	phr = sVal() // grab current phrase
	// if (enabledCiphCount == 0 || phr == "") return // no enabled ciphers, empty phraseBox
	
	var result_columns = enabledCiphColumns
	if (enabledCiphCount <= enabledCiphColumns) { result_columns = enabledCiphCount }
	// else if (enabledCiphCount > 6 && enabledCiphCount <= 20) { result_columns = 2 }
	// else { result_columns = 4 }

	var cur_ciph_index = 0 // index of current of enabled cipher that will be added to the table (total # of ciphers added so far + 1)
	var new_row_opened = false // condition to open new row inside table
	var odd_col = true // odd = "cipher name - value", even = "value - cipher name", used in each row
	//var n_of_rows = 0 // number of rows inside cipher table
	var last_row_elements = 0 // number of ciphers in the last row
	var ciph_in_row = 0 // count active ciphers in row
	var cur_col = "" // current cipher color
	
	var o = '<table class="phraseGemContainer"><tbody>'
	
	//n_of_rows = Math.ceil(cipherList.length / result_columns) // 6.0 => 6 rows, 6.25 => 7 rows
	last_row_elements = enabledCiphCount % result_columns
	
	for (i = 0; i < cipherList.length; i++) { // <= to include last row
		if (cipherList[i].enabled) { // for active ciphers
			cur_ciph_index++
			if (!new_row_opened) { // check if new row has to be opened
				o += '<tr>'
				odd_col = true // reset on each new row
				new_row_opened = true
			}
			if (ciph_in_row < result_columns) { // until number of ciphers in row equals number of colums
				cur_col = (optColoredCiphers) ? 'color: hsl('+cipherList[i].H+' '+cipherList[i].S+'% '+cipherList[i].L+'% / 1);' : ''
				// a wheel cipher's result is a symbol string, not a number: it needs
				// room to wrap instead of overrunning the neighbouring name cell, and
				// the number-properties tooltip has nothing to say about it
				var valSpan = cipherList[i].wheelCipher
					? '<span class="wheelVal">'+cipherList[i].calcGematria(phr)+'</span>'
					: '<span class="numProp">'+cipherList[i].calcGematria(phr)+'<span>'
				if (odd_col) { // odd column, "cipher name - value"
					o += '<td class="phraseGemCiphName" style="'+cur_col+'">'+cipherList[i].cipherName+'</td>'
					o += '<td class="phraseGemValueOdd" style="'+cur_col+'">'+valSpan+'</td>'
					ciph_in_row++
					odd_col = false
					//console.log(cipherList[i].cipherName+": odd")
				} else if (!odd_col) { // even column, "value - cipher name"
					o += '<td class="phraseGemValueEven" style="'+cur_col+'">'+valSpan+'</td>'
					o += '<td class="phraseGemCiphName" style="'+cur_col+'">'+cipherList[i].cipherName+'</td>'
					ciph_in_row++
					odd_col = true
					//console.log(cipherList[i].cipherName+": even")
				}
				if (cur_ciph_index == enabledCiphCount && last_row_elements !== 0) { // last enabled cipher is added and last row is not fully populated
					for (n = 0; n < result_columns - last_row_elements; n++) { // for remaining empty cells in last row
						if (odd_col) {
							o += '<td class="phraseGemCiphNameBlank"></td>'
							o += '<td class="phraseGemValueOdd"></td>'
							odd_col = false
						} else if (!odd_col) {
							o += '<td class="phraseGemValueEven"></td>'
							o += '<td class="phraseGemCiphNameBlank"></td>'
							odd_col = true
						}
					}
				}
				if (ciph_in_row == result_columns) { // check if row needs to be closed
					o += '</tr>'
					ciph_in_row = 0 // reset cipher count
					new_row_opened = false
				}
			}
		}
	}
	o += '</tbody></table>'
	
	document.getElementById("enabledCiphTable").innerHTML += o
}

// =================== Phrase Box - History Table ===================

// The one local clear operation. Keyboard navigation never reaches this:
// every user-facing caller must first pass its explicit two-step confirmation.
// A Matches filter keeps the complete list in userHistory while sHistory is
// only the visible projection, so both must be emptied together or the sync
// watcher will faithfully upload the hidden copy again.
// The phrase table excludes numbers. Keep only bounded per-member counts on this device.
function recordDexNumber(raw) {
 if (typeof authUser === "undefined" || !authUser || !authUser.id) return
 var key = "cyphers.dex.counts." + authUser.id
 try {
  if (raw === null) {
   localStorage.removeItem(key)
   return
  }
  var value = String(raw).trim()
  if (!/^\d{1,7}$/.test(value)) return
  var n = Number(value)
  var list = JSON.parse(localStorage.getItem(key) || "[]")
  if (!Array.isArray(list)) list = []
  var old = list.find(function (row) { return row.n === n })
  var next = [{n:n, count:old ? old.count + 1 : 1}].concat(list.filter(function(row){return row.n !== n}))
  localStorage.setItem(key, JSON.stringify(next.slice(0, 100)))
  window.dispatchEvent(new Event("cyphers:dex-entered"))
 } catch (err) { /* The calculator still works if storage is blocked. */ }
}

function clearHistoryTable(skipSync) {
 if (!skipSync && typeof recordDexNumber === "function") recordDexNumber(null)
	if (typeof histSelectionReset === "function") histSelectionReset(false)
	sHistory = []
	if (typeof userHistory !== "undefined" && Array.isArray(userHistory)) userHistory = []
	var tArea = document.getElementById("HistoryTableArea")
	if (tArea !== null) tArea.innerHTML = ""
	if (!skipSync && typeof histSyncTableCleared === "function") histSyncTableCleared()
	// emptied without a table redraw, so the corner launcher is cleared here too
	if (typeof histSelectCornerRender === "function") histSelectCornerRender(false)
}

// The phrase swarm is an explicit domain action. It used to occupy key code
// 35 in phraseBoxKeypress(), which also made the native End key (and laptop
// Fn + Right) mutate history. Keep the generator itself unchanged while
// leaving browser text navigation alone.
function enterPhraseAsWords() {
	phr = sVal() // get phrase from SearchField
	phr = phr.replace(/\t/g, " ") // replace tab with spaces
	phr = phr.replace(/ +/g, " ") // remove double spaces
	// phr = phr.replace(/(\.|,|:|;|\\|)/g, "") // remove special characters, last one is "|"

	wordArr = phr.split(" ") // split string to array, space delimiter
	phrLimit = optPhraseLimit // max phrase length
	var phrase = ""; var k = 1;

	// for (i = 0; i < wordArr.length; i++) { // phrases in normal order
	// 	k = 1 // word count
	// 	phrase = wordArr[i]
	// 	addPhraseToHistory(phrase, false)
	// 	while (k < phrLimit && i+k < wordArr.length) { // add words to a phrase, check it is within array size
	// 		phrase += " "+wordArr[i+k]
	// 		addPhraseToHistory(phrase, false)
	// 		k++
	// 	}
	// }

	var tArr = []; var phrasePos; // temporary history array
	for (i = wordArr.length-1; i > -1; i--) { // add phrases in reverse order, so you don't have to read backwards
		k = 1 // word count
		phrase = wordArr[i]
		if (isNaN(phrase)) { // add first word if not a number
			phrasePos = tArr.indexOf(phrase);
			if (phrasePos > -1) tArr.splice(phrasePos, 1) // remove existing phrase
			tArr.unshift(phrase) // add new phrase in the beginning (since building is in reverse order)
		}
		while (k < phrLimit && i-k > -1) { // add words to a phrase, check it is within wordArr size
			phrase = wordArr[i-k]+" "+phrase
			if (isNaN(phrase)) {
				phrasePos = tArr.indexOf(phrase);
				if (phrasePos > -1) tArr.splice(phrasePos, 1) // remove existing phrase
				tArr.unshift(phrase) // add new phrase in the beginning (since building is in reverse order)
			}
			k++
		}
	}
	for (i = 0; i < tArr.length; i++) { // add phrases to history table
		sHistory.push(tArr[i])
		if (typeof histSyncEntered === "function") histSyncEntered(tArr[i])
	}
	updateHistoryTable() // update table only once after all phrases are added
}

function phraseBoxKeypress(e) { // run on each keystroke inside text box - onkeydown="navHistory(event.keyCode) - from index.html
	if (e !== 13 && e !== 38 && e !== 40 && e !== 46) return
	var phrPos, pBox
	phr = sVal() // get phrase from SearchField
	pBox = document.getElementById("phraseBox")

	phrPos = sHistory.indexOf(phr) // position of phrase in History array
	switch (e) { // keypress event
		case 13: // Enter, Go (Android)
			if (!optNewPhrasesGoFirst) { addPhraseToHistory(phr, true) } // enter as single phrase
			else { addPhraseToHistoryUnshift (phr, true) } // insert in the beginning
			pBox.value = "" // clear textbox on Enter
			break
		case 38: // Up Arrow
			if (sHistory.length > 0) {
				if (phrPos > 0) {phr = sHistory[phrPos - 1]} // load previous phrase
				else if (phrPos <= 0) {phr = sHistory[sHistory.length-1]} // back to last phrase
				pBox.value = phr; updateWordBreakdown(); updateEnabledCipherTable()
			}
			break
		case 40: // Down Arrow
			if (sHistory.length > 0) {
				if (phrPos < sHistory.length-1 && phrPos > -1) {phr = sHistory[phrPos + 1]} // load next phrase
				else if (phrPos == -1 || phrPos == sHistory.length-1) {phr = sHistory[0]} // back to the first phrase
				pBox.value = phr; updateWordBreakdown(); updateEnabledCipherTable()
			}
			break
		case 46: // Delete - remove entries from history
			pBox.value = ""
			if (phrPos < 0 || !historyRemovePhrases([phr], true)) updateTables()
			break
	}
}

function addPhraseToHistory(phr, upd) { // add new phrase to search history
	var phrPos
	if (phr !== "" && isNaN(phr) || phr == "Infinity") { // if input is not empty and not a number
		phrPos = sHistory.indexOf(phr);
		if (phrPos > -1) { // if phrase is in history
			sHistory.splice(phrPos, 1) // first remove it from array
		}
		sHistory.push(phr) // insert it in the end
		if (typeof histSyncEntered === "function") histSyncEntered(phr)
	}
	if (upd) updateHistoryTable() // table update condition
}

function addPhraseToHistoryUnshift(phr, upd) { // add new phrase to the beginning
	var phrPos
	if (phr !== "" && isNaN(phr) || phr == "Infinity") { // if input is not empty and not a number
		phrPos = sHistory.indexOf(phr);
		if (phrPos > -1) { // if phrase is in history
			sHistory.splice(phrPos, 1) // first remove it from array
		}
		sHistory.unshift(phr) // insert it in the beginning
		if (typeof histSyncEntered === "function") histSyncEntered(phr)
	}
	if (upd) updateHistoryTable() // table update condition
}

// ======================== History selection ========================

function historyUniquePhrases(phrases) {
	var out = []
	var seen = new Set()
	for (var i = 0; i < phrases.length; i++) {
		var phrase = phrases[i]
		if (typeof phrase !== "string" || seen.has(phrase)) continue
		seen.add(phrase)
		out.push(phrase)
	}
	return out
}

function historyWithoutPhrases(history, phrases) {
	var remove = (phrases instanceof Set) ? phrases : new Set(phrases)
	return history.filter(function (phrase) { return !remove.has(phrase) })
}

// The whole History Table. While a match filter is on that is in userHistory,
// and sHistory holds what matches, and what was entered since.
function historyUnfiltered() {
	var entered = historyWithoutPhrases(sHistory, userHistory)
	return optNewPhrasesGoFirst ? entered.concat(userHistory) : userHistory.concat(entered)
}

function histSelectionReset(redraw) {
	histSelectionMode = false
	histSelectedPhrases.clear()
	if (typeof profileDisarm === "function") profileDisarm()
	if (redraw && typeof updateHistoryTable === "function") updateHistoryTable()
}

function histSelectionPruneToVisible(visiblePhrases) {
	if (!histSelectionMode || histSelectedPhrases.size === 0) return false
	var visible = new Set(visiblePhrases)
	var changed = false
	histSelectedPhrases.forEach(function (phrase) {
		if (visible.has(phrase)) return
		histSelectedPhrases.delete(phrase)
		changed = true
	})
	if (changed && typeof profileDisarm === "function") profileDisarm()
	return changed
}

function histSelectionRowCount() {
	var rows = 0
	for (var i = 0; i < sHistory.length; i++) {
		if (histSelectedPhrases.has(sHistory[i])) rows++
	}
	return rows
}

function histSelectionCountLabel() {
	var phrases = histSelectedPhrases.size
	var rows = histSelectionRowCount()
	var label = phrases + (phrases === 1 ? " phrase selected" : " phrases selected")
	if (rows > phrases) label += " · " + rows + " rows"
	return label
}

function histSelectionRefreshDom() {
	var cells = document.querySelectorAll(".HistoryTable .hP[data-ind]")
	for (var i = 0; i < cells.length; i++) {
		var ind = Number(cells[i].getAttribute("data-ind"))
		var phrase = sHistory[ind]
		var selected = histSelectedPhrases.has(phrase)
		cells[i].classList.toggle("histPhraseSelected", selected)
		if (cells[i].parentElement !== null) cells[i].parentElement.classList.toggle("histRowSelected", selected)
		var box = cells[i].querySelector(".histSelectCheck")
		if (box !== null) box.checked = selected
	}

	var count = document.getElementById("histSelectedCount")
	if (count !== null) count.textContent = histSelectionCountLabel()
	var remove = document.getElementById("histRemoveSelectedBtn")
	if (remove !== null) {
		remove.disabled = histSelectedPhrases.size === 0
		var removeLabel = "Remove selected phrases from history"
		if (histSelectedPhrases.size > 0) {
			removeLabel = "Remove " + histSelectedPhrases.size
				+ (histSelectedPhrases.size === 1 ? " selected phrase" : " selected phrases")
				+ " from history"
			if (histSelectionRowCount() > histSelectedPhrases.size) {
				removeLabel += "; this will remove all " + histSelectionRowCount() + " matching rows"
			}
		}
		remove.setAttribute("aria-label", removeLabel)
	}
}

function histSelectionToggleMode(e) {
	if (e && typeof e.stopPropagation === "function") e.stopPropagation()
	if (typeof profileDisarm === "function") profileDisarm()
	histSelectionMode = !histSelectionMode
	histSelectedPhrases.clear()
	updateHistoryTable()
	var target = histSelectionMode
		? document.querySelector(".histSelectCheck")
		: document.querySelector(".histSelectModeBtn")
	if (target !== null) target.focus()
}

function histSelectionCancel() {
	if (!histSelectionMode) return
	histSelectionReset(true)
	var target = document.querySelector(".histSelectModeBtn")
	if (target !== null) target.focus()
}

function histSelectionToggleIndex(ind) {
	if (!histSelectionMode || ind < 0 || ind >= sHistory.length) return
	var phrase = sHistory[ind]
	if (typeof profileDisarm === "function") profileDisarm()
	if (histSelectedPhrases.has(phrase)) histSelectedPhrases.delete(phrase)
	else histSelectedPhrases.add(phrase)
	histSelectionRefreshDom()
}

function histSelectionSelectVisible() {
	if (!histSelectionMode) return
	if (typeof profileDisarm === "function") profileDisarm()
	var cells = document.querySelectorAll(".HistoryTable .hP[data-ind]")
	for (var i = 0; i < cells.length; i++) {
		var ind = Number(cells[i].getAttribute("data-ind"))
		if (ind >= 0 && ind < sHistory.length) histSelectedPhrases.add(sHistory[ind])
	}
	histSelectionRefreshDom()
}

// One explicit phrase-removal contract for the history table. A filter keeps
// the complete list in userHistory and puts only the visible projection in
// sHistory, so both arrays must lose the exact phrase before sync takes its
// snapshot. Filtering instead of splicing also removes duplicate local rows,
// matching the database's unique (user_id, phrase) identity.
function historyRemovePhrases(phrases, flush) {
	var exact = historyUniquePhrases(Array.isArray(phrases) ? phrases : [])
	if (exact.length === 0) return 0
	var remove = new Set(exact)
	var visibleNext = historyWithoutPhrases(sHistory, remove)
	var fullNext = null
	if (typeof userHistory !== "undefined" && Array.isArray(userHistory) && userHistory.length > 0) {
		fullNext = historyWithoutPhrases(userHistory, remove)
	}
	var changed = visibleNext.length !== sHistory.length || (fullNext !== null && fullNext.length !== userHistory.length)
	if (!changed) return 0

	sHistory = visibleNext
	if (fullNext !== null) userHistory = fullNext
	if (typeof histDisplayOrder !== "undefined") histDisplayOrder = null
	histSelectionReset(false)

	// updateHistoryTable() deliberately returns on an empty array; empty the old
	// markup before updateTables() so the just-removed rows cannot linger.
	if (sHistory.length === 0) {
		var area = document.getElementById("HistoryTableArea")
		if (area !== null) area.innerHTML = ""
	}
	updateTables()
	// the last one of the table is no history cleared: another device may have more
	if (flush !== false && typeof histSyncFlush === "function") histSyncFlush()
	return exact.length
}

// Cyphers platform: a phrase taken out in the site's Saved page while that is
// open over this one (src/components/CalcTopBar.tsx) leaves this table at once
// as well. Saved tells the account.
// Gives back what puts it where it was, for the Undo there; null when it was
// not in the table.
function historyTakeOut(phrase) {
	var toldElsewhere = typeof histSyncToldElsewhere === "function" ? histSyncToldElsewhere : function (change) { return change() }
	var filtered = userHistory.length > 0 // a match filter keeps the whole list there, and only what matches in sHistory
	var shownAt = sHistory.indexOf(phrase)
	var at = filtered ? userHistory.indexOf(phrase) : shownAt
	if (toldElsewhere(function () { return historyRemovePhrases([phrase], false) }) === 0) return null
	return function () {
		var stillFiltered = userHistory.length > 0
		var whole = stillFiltered ? userHistory : sHistory
		if (whole.indexOf(phrase) > -1 || sHistory.indexOf(phrase) > -1) return // entered again meanwhile
		toldElsewhere(function () {
			whole.splice(at > -1 ? at : whole.length, 0, phrase)
			if (filtered && stillFiltered && shownAt > -1) sHistory.splice(shownAt, 0, phrase)
		})
		if (typeof histDisplayOrder !== "undefined") histDisplayOrder = null
		updateTables()
	}
}

function histRemoveSelectedClick(btn) {
	var count = histSelectedPhrases.size
	if (!histSelectionMode || count === 0) return
	var rows = histSelectionRowCount()
	var label = "Remove " + count + (count === 1 ? " phrase" : " phrases")
	if (rows > count) label += " / " + rows + " rows"
	label += "?"
	if (typeof profileConfirmClick !== "function" || !profileConfirmClick(btn, label)) return
	var phrases = Array.from(histSelectedPhrases)
	var removed = historyRemovePhrases(phrases, true)
	if (removed > 0 && typeof displayCalcNotification === "function") {
		displayCalcNotification("Removed " + removed + (removed === 1 ? " phrase" : " phrases") + " from history", 2200)
	}
}

// The launcher lives in the fixed top-left slot beside the sliders icon
// (#histSelectCorner, index.html), not in the table header, so the results
// table stays clean in screenshots. Redrawn with the table so its pressed
// state always matches histSelectionMode; empty while there is no history.
function histSelectCornerRender(show) {
	var slot = document.getElementById("histSelectCorner")
	if (slot === null) return
	// Cyphers platform: the icon opens the Delete phrases panel, so it is
	// drawn whether or not there is history; what follows the history is the
	// Delete phrases button in its panel, which needs rows to pick from
	slot.innerHTML = histSelectionModeButtonHtml()
	var del = document.getElementById("histDeleteBtn")
	if (del !== null) {
		del.disabled = (sHistory.length === 0)
		del.value = histSelectionMode ? "\u2713 Done selecting" : "\uD83D\uDDD1 Delete phrases\u2026"
	}
}

function histSelectionModeButtonHtml() {
	// Cyphers platform: this icon opens a short panel (platformCornerMenus)
	// whose one button, Delete phrases, starts picking history phrases to
	// remove - what a click here used to start.
	var box = document.getElementById("optionsCornerPanel")
	var expanded = (box !== null && box.classList.contains("cornerPanelOpen")) ? "true" : "false"
	return '<button type="button" class="histSelectModeBtn"'
		+' aria-label="Delete phrases" title="Delete phrases" aria-haspopup="true" aria-controls="optionsCornerPanel" aria-expanded="'+expanded+'" onclick="cornerMenuToggle(\'options\', event)">'
		+'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
		+'<rect x="3" y="4" width="4" height="4"></rect><path d="M4 6l1 1 2-3"></path>'
		+'<line x1="10" y1="6" x2="21" y2="6"></line><rect x="3" y="14" width="4" height="4"></rect><line x1="10" y1="16" x2="21" y2="16"></line>'
		+'</svg></button>'
}

function histSelectionToolbarHtml() {
	if (!histSelectionMode) return ""
	return '<div class="histBatchBar" role="toolbar" aria-label="History selection">'
		+'<span id="histSelectedCount" class="histSelectedCount" aria-live="polite">'+escHtml(histSelectionCountLabel())+'</span>'
		+'<button type="button" class="histBatchBtn" onclick="histSelectionSelectVisible()">Select visible</button>'
		+'<button type="button" id="histRemoveSelectedBtn" class="histBatchBtn histBatchRemove" onclick="histRemoveSelectedClick(this)"'+(histSelectedPhrases.size === 0 ? ' disabled' : '')+'>Remove</button>'
		+'<button type="button" class="histBatchBtn" onclick="histSelectionCancel()">Cancel</button>'
		+'</div>'
}

function updateHistoryTable(hltBoolArr) {
	var ms, i, x, y, z, curCiph, curCiphCol, gemVal
	var activeColumns = cipherList.filter(function (cipher) { return cipher.enabled })
	histTable = document.getElementById("HistoryTableArea")
	
	if (sHistory.length == 0) {
		histTable.innerHTML = ""
		histSelectionReset(false)
		histSelectCornerRender(false)
		return
	}
	histSelectCornerRender(true)

	prevPhrID = -1 // reset phrase selection
	ms = ''

	highlt = document.getElementById("highlightBox").value.replace(/ +/g," ") // get value of Highlight textbox, remove double spaces
	
	var hltMode = false // highlighting mode
	if (highlt !== "") {
		highlt_num = highlt.split(" "); // create array, space delimited numbers
		highlt_num = highlt_num.map(function (e) { return parseInt(e, 10); }) // parse string array as integer array to exclude quotes
		highlt_num = removeZeroHlt(highlt_num)
		hltMode = true
	}

	var dispPhrase = "" // phrase to display inside history table
	var tmpComment = ""; var commentMatch;

	// "Find Matches" can reorder rows so the most-matched phrases stack at the
	// top. x stays the index into sHistory (row clicks and hltBoolArr depend on
	// it), xi is the position on screen.
	var dispOrder = (typeof getHistDisplayOrder === "function") ? getHistDisplayOrder() : null

	// after Find Matches the order holds only the phrases that matched, so the
	// row count comes from the order rather than from sHistory
	var rowCount = (dispOrder !== null) ? dispOrder.length : sHistory.length
	var visiblePhrases = []
	for (var visibleIndex = 0; visibleIndex < rowCount; visibleIndex++) {
		var sourceIndex = (dispOrder !== null) ? dispOrder[visibleIndex] : visibleIndex
		if (sourceIndex >= 0 && sourceIndex < sHistory.length) visiblePhrases.push(sHistory[sourceIndex])
	}
	histSelectionPruneToVisible(visiblePhrases)
	ms += histSelectionToolbarHtml()
	ms += '<table class="HistoryTable'+(histSelectionMode ? ' histSelectionMode' : '')+'"><tbody>'

	// ...and the ciphers that carried none of those matches are dropped too, so
	// the result is not padded out with columns of misses. null the rest of the
	// time, when every enabled cipher is shown.
	var hiddenCiph = (typeof histHiddenCipherSet === "function") ? histHiddenCipherSet() : null
	var ciphShown = function (name) { return hiddenCiph === null || hiddenCiph[name] !== true }

	for (var xi = 0; xi < rowCount; xi++) {
		x = (dispOrder !== null) ? dispOrder[xi] : xi

		if (xi % 25 == 0) { // show header after each 25 phrases
			// Left empty when unnamed. The corner cell is part of the table's
			// shape, not a place for instructions - the right-click menu is where
			// the feature is announced.
			//
			// histRow gives this the same far-right hover/focus x the phrase
			// rows have (see .histDelX in styles.css), but for the whole table -
			// only on the first header, xi===0, so a long table never scatters
			// several "delete everything" controls through it. .mP already has
			// its own tap target (rename the table) that replaces its content
			// outright, so the tabindex and the x live on the first cipher
			// header cell instead, not the corner.
			var showClearAll = (xi === 0)
			var clearAllDone = false
			ms += '<tr class="cH histRow"><td class="mP" title="Click to name this table"><span class="histCaptionText">'+escHtml(optHistTableCaption)+'</span></td>'
			for (z = 0; z < cipherList.length; z++) {
				if (cipherList[z].enabled && ciphShown(cipherList[z].cipherName)) {
					curCiphCol = (optColoredCiphers) ? 'color: hsl('+cipherList[z].H+' '+cipherList[z].S+'% '+cipherList[z].L+'% / 1);' : ''
					var tabAttr = ""
					var clearClass = ""
					var clearBtn = ""
					if (showClearAll && !clearAllDone) {
						tabAttr = ' tabindex="0"'
						clearClass = " histClearTab"
						clearBtn = '<button type="button" class="histDelX" aria-label="Delete the whole history table" title="Delete the whole history table" onclick="histClearAllBtnClick(this)">&times;</button>'
						clearAllDone = true
					}
					if (compactHistoryTable) {
						ms += '<td class="hCV'+clearClass+'"'+tabAttr+' style="height: '+calcCipherNameHeightPx(cipherList[z].cipherName)+'px;"><span class="hCV2" style="'+curCiphCol+'">'+cipherList[z].cipherName+'</span>'+clearBtn+'</td>' // color of cipher displayed in the table
					} else {
						ms += '<td class="hC'+clearClass+'"'+tabAttr+' style="'+curCiphCol+' max-width: '+calcCipherNameWidthPx(cipherList[z].cipherName)+'px; min-width: '+calcCipherNameWidthPx(cipherList[z].cipherName)+'px;">'+cipherList[z].cipherName+clearBtn+'</td>' // color of cipher displayed in the table
					}
				}
			}
			ms += "</tr>"
		}

		if (optAllowPhraseComments) {
			tmpComment = "" // reset
			commentMatch = sHistory[x].match(/\[.+\]/g) // find comment
			if (commentMatch !== null) {
				tmpComment = commentMatch[0]
			}
			// comment first, phrase without comment and leading/trailing spaces
			dispPhrase = '<span class="pCHT">'+escHtml(tmpComment)+'</span>' + escHtml(sHistory[x].replace(/\[.+\]/g, '').trim())
		} else {
			dispPhrase = escHtml(sHistory[x])
		}
		// histDelX sits inside .hP rather than .hP itself being positioned, so
		// its position:absolute skips .hP (left position:static) and resolves
		// against .histRow below instead - true top-right corner of the row,
		// not just of the phrase cell, without adding a column for it.
		//
		// tabindex makes .hP a tap target in its own right: mobile has no
		// hover, so :focus-within is what reveals the × there - tapping the
		// entry focuses it, tapping elsewhere moves focus off and hides it
		// again. The same tabindex is what lets a keyboard Tab to it too.
		var phraseSelected = histSelectionMode && histSelectedPhrases.has(sHistory[x])
		ms += '<tr class="histRow'+(phraseSelected ? ' histRowSelected' : '')+'"><td class="hP'+(phraseSelected ? ' histPhraseSelected' : '')+'" data-ind="'+x+'" tabindex="'+(histSelectionMode ? '-1' : '0')+'">'
		if (histSelectionMode) {
			ms += '<span class="histSelectMark"><input class="histSelectCheck" type="checkbox" data-ind="'+x+'"'
				+(phraseSelected ? ' checked' : '')+' aria-label="Select phrase: '+escHtml(sHistory[x])+'"><span class="histSelectGlyph" aria-hidden="true"></span></span>'
		}
		ms += '<span class="histPhraseText">'+dispPhrase+'</span>'
		ms += '<button type="button" class="histDelX" aria-label="Delete this phrase" title="Delete this phrase" onclick="histDeleteBtnClick(this, '+x+')">&times;</button>'
		ms += '</td>' // hP - history phrase, add data index
		var col = "" // value color

		// Keep the enabled index for highlights, even when a column is hidden.
		for (y = 0; y < activeColumns.length; y++) {
			curCiph = activeColumns[y]
			if (ciphShown(curCiph.cipherName)) {
				gemVal = curCiph.calcGematria(sHistory[x]) // value only
				
				//phrase x, cipher y
				col = (optColoredCiphers) ? 'hsl('+curCiph.H+' '+curCiph.S+'% '+curCiph.L+'% / 1)' : '' // default value color

				// if highlight mode is on
				if (hltMode) {
					// if cross cipher match and highlight box doesn't include number
					if ( optFiltCrossCipherMatch && !highlt_num.includes(gemVal) ) {
						col = (optColoredCiphers) ? 'hsl('+curCiph.H+' '+curCiph.S+'% '+curCiph.L+'% / '+alphaHlt+')' : 'hsl(0 0% 70% / '+alphaHlt+')'
					// hltBoolArr was passed and value inside hltBoolArr is not active (optFiltSameCipherMatch)
					} else if ( typeof hltBoolArr !== 'undefined' && hltBoolArr[x][y] == false ) {
						col = (optColoredCiphers) ? 'hsl('+curCiph.H+' '+curCiph.S+'% '+curCiph.L+'% / '+alphaHlt+')' : 'hsl(0 0% 70% / '+alphaHlt+')'
					}
				}

				if (optNumerologyMode && !curCiph.wheelCipher) { // a symbol string has no digital root
					// 79 -> 16 -> 7, stopping at a single digit or a master number
					var chain = reductionChain(gemVal)
					var spanVal = ''
					for (var q = 0; q < chain.length; q++) {
						if (q > 0) spanVal += '<span class="gA" style="color: '+col+'">&#10148;</span>'
						spanVal += '<span style="color: '+col+'" class="gV'+(q === chain.length-1 ? ' gRoot' : '')+'"> '+chain[q]+' </span>'
					}
					ms += '<td class="tC nW">'+spanVal+'</td>'
				} else {
					// "gV" opts the cell into the number-properties tooltip, which
					// searches the prime/fibonacci/triangular/star tables. Handing it a
					// symbol string makes every comparison NaN, so no scan ever breaks
					// early and the tab locks up - wheel values get a plain class.
					var valCls = curCiph.wheelCipher ? 'gVW' : 'gV'
					ms += '<td class="tC"><span style="color: '+col+'" class="'+valCls+'"> '+gemVal+' </span></td>'
				}
			}
		}
		ms += '</tr>'
	}

	ms += '</tbody></table>'
	histTable.innerHTML = ms
}

// Row-level delete for the History Table's × (see updateHistoryTable()). Same
// removal Shift+Click on the phrase cell already does - this only adds a tap
// target that does not depend on a keyboard modifier or a mouse hover, so it
// also works on a phone (via Edit mode) and reaches the same control via Tab.
// profileConfirmClick() (profile-tab.js) arms the button on the first tap and
// only deletes on the second, so a stray tap or click cannot delete a phrase
// by accident.
function histDeleteBtnClick(btn, ind) {
	if (typeof profileConfirmClick === "function" && !profileConfirmClick(btn, "Sure?")) return
	if (ind < 0 || ind >= sHistory.length) return
	historyRemovePhrases([sHistory[ind]], true)
}

// Whole-table equivalent of histDeleteBtnClick() - same far-right hover/focus
// x and the same arm-then-confirm contract. The Matches button also comes
// through here, so no visible clear control bypasses confirmation.
function histClearAllBtnClick(btn) {
	var confirmed = (typeof profileConfirmClick === "function")
		? profileConfirmClick(btn, "Clear?")
		: window.confirm("Clear the history table?")
	if (!confirmed) return
	clearHistoryTable()
}
