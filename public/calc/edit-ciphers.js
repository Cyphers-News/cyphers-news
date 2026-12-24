// ========================== Edit Ciphers ==========================

// Edit Ciphers, redrawn (Cyphers platform, 16 Dec 2026): a letter grid instead of two comma lists, Start from presets, a
// Try it box, category chips and switches. The original fields keep their ids
// (custCipherNameInput, custCipherCatInput, custCipherAlphabet,
// custCipherGlobVals, custChar0.., chVal0.., chkbox_IDM, chkbox_CS), so
// clicking a cypher's name in the results still loads it here and
// addNewCipherAction reads exactly what it always read. The comma lists live
// on under "Paste a list instead".
var ecStartSel = "ordinal" // which Start from is lit

function toggleEditCiphersMenu() {

	if (!editCiphersMenuOpened) {

		closeAllOpenedMenus()

		editCiphersMenuOpened = true

		var o = '<div class="editCiphersContainer calcTool ecTool">'
		o += '<input class="closeMenuBtn" type="button" value="&#215;" onclick="closeAllOpenedMenus()">'
		o += '<div class="ctTitle">Make a cypher</div>'
		o += '<div class="ctSub">Start from a cypher you know, change the numbers you want, add it to the list. To edit one, tap its name in the results.</div>'

		o += '<div class="ctHead ctFirst"><span class="ctN">1</span>Name it</div>'
		o += '<div class="ecTwo">'
		o += '<div><div class="ctLbl">Cypher name</div><input id="custCipherNameInput" class="ctField" type="text" autocomplete="off" oninput="checkCustCipherName()" placeholder="My Cypher"></div>'
		o += '<div><div class="ctLbl">Category</div><div class="ecCats" id="ecCats"></div>'
		o += '<input id="custCipherCatInput" class="ctField" type="text" autocomplete="off" placeholder="New category name" value="Custom" oninput="ecCatSync()"></div>'
		o += '</div>'

		o += '<div class="ctHead"><span class="ctN">2</span>Letters and values<span class="ctHint">tap a number to change it</span></div>'
		o += '<div class="ecStart"><span class="ctLbl">Start from</span><div class="calmSeg ecStartBar" id="ecStartBar">'
		o += '<button type="button" class="calmSegOpt" data-start="blank" onclick="ecStartFrom(&quot;blank&quot;)">Blank</button>'
		o += '<button type="button" class="calmSegOpt" data-start="ordinal" onclick="ecStartFrom(&quot;ordinal&quot;)">Ordinal</button>'
		o += '<button type="button" class="calmSegOpt" data-start="reverse" onclick="ecStartFrom(&quot;reverse&quot;)">Reverse</button>'
		o += '<label class="calmSegOpt ecCopy" data-start="copy"><select id="ecCopySel" onchange="ecStartFrom(&quot;copy&quot;, this.value)" aria-label="Copy a cypher"><option value="">Copy a cypher ▾</option>'
		for (var c = 0; c < cipherList.length; c++) {
			if (cipherList[c].wheelCipher) continue
			o += '<option value="'+c+'">'+escHtml(cipherList[c].cipherName)+'</option>'
		}
		o += '</select></label>'
		o += '</div></div>'
		o += '<div id="custCipherIndCtrls"></div>' // the letter grid
		o += '<div class="ecUnder"><span class="ctHint2">+ adds a number, a symbol or a letter from another alphabet. &#215; takes one out.</span><button type="button" class="ctLink" onclick="ecTogglePaste()">Paste a list instead</button></div>'
		o += '<div class="ecPaste" id="ecPaste" hidden>'
		o += '<div class="ctLbl">Characters, in order</div><input id="custCipherAlphabet" class="ctField" type="text" autocomplete="off" oninput="createIndLetterControls()" placeholder="abcdefghijklmnopqrstuvwxyz">'
		o += '<div class="ctLbl ecGap">Values, in the same order, commas between</div><textarea id="custCipherGlobVals" class="ctField" autocomplete="off" oninput="createIndLetterControls()" placeholder="1,2,3"></textarea>'
		o += '</div>'
		o += '<div class="ecTry"><span class="ctLbl">Try it</span><input id="ecTryInput" class="ctField" type="text" autocomplete="off" placeholder="Type a phrase" oninput="ecTry()"><span class="ecTryOut" id="ecTryOut">0</span></div>'

		o += '<div class="ctHead"><span class="ctN">3</span>How it reads</div>'
		o += '<div class="ecOpts"><div id="diacrChkbox">'+ecIdmHTML()+'</div><div id="caseSensChkbox">'+ecCsHTML()+'</div></div>'

		o += '<div id="custCipherButtonArea" class="ecBtns"><input class="ciphEditBtn ecGo" type="button" value="Add new cypher" onclick="addNewCipherAction()"></div>' // buttons
		o += '</div>'

		document.getElementById("editCiphersMenuArea").innerHTML += o // add element to page
		ecStartFrom("ordinal") // a grid to change, rather than an empty box
		ecCatSync()
	} else {
		document.getElementById("editCiphersMenuArea").innerHTML = "" // clear
		editCiphersMenuOpened = false
	}
}

// the two reading options as switches; init-variables.js redraws them with these
// when a cypher is loaded by its name
function ecIdmHTML() {
	return '<label class="ctSw"><input type="checkbox" id="chkbox_IDM" onclick="conf_IDM()"'+(ignoreDiarciticsCustom ? ' checked' : '')+'><i></i>Accents count as plain letters (é = e)</label>'
}
function ecCsHTML() {
	return '<label class="ctSw"><input type="checkbox" id="chkbox_CS" onclick="conf_CS()"'+(caseSensitiveCustom ? ' checked' : '')+'><i></i>Capitals have their own values</label>'
}

// Start from: fill the grid in one press
function ecStartFrom(kind, idx) {
	var abc = "abcdefghijklmnopqrstuvwxyz", chars = "", vals = [], n
	if (kind === "ordinal") { chars = abc; for (n = 1; n <= 26; n++) vals.push(n) }
	else if (kind === "reverse") { chars = abc; for (n = 26; n >= 1; n--) vals.push(n) }
	else if (kind === "copy") {
		var cp = cipherList[Number(idx)]
		if (idx === "" || typeof cp === "undefined") return
		for (n = 0; n < cp.cArr.length; n++) chars += String.fromCharCode(cp.cArr[n])
		vals = cp.vArr.slice(0, cp.cArr.length)
		ignoreDiarciticsCustom = cp.diacriticsAsRegular == true
		caseSensitiveCustom = cp.caseSensitive == true
		var d = document.getElementById("diacrChkbox"); if (d !== null) d.innerHTML = ecIdmHTML()
		d = document.getElementById("caseSensChkbox"); if (d !== null) d.innerHTML = ecCsHTML()
	}
	document.getElementById("custCipherAlphabet").value = chars
	document.getElementById("custCipherGlobVals").value = vals.join(",")
	ecStartSel = kind
	if (kind !== "copy") { var sel = document.getElementById("ecCopySel"); if (sel !== null) sel.value = "" }
	createIndLetterControls()
	ecStartSync()
}

// A cypher made on the site's Cryptogram page (src/lib/cryptogram/own.ts,
// sendToCalculator) waits in this tab's sessionStorage for a minute. Opened
// with /?open=ciphers, the editor is filled in with it, name and all; the
// member presses Add (or Update) themselves, so it is saved the calculator's
// own way. Read once and cleared; anything malformed is ignored.
function ecTakeSent() {
	var SENT = "cyphers.calc.cypher", raw = null, d = null
	try { raw = window.sessionStorage.getItem(SENT); window.sessionStorage.removeItem(SENT) } catch (e) { return false }
	if (raw === null) return false
	try { d = JSON.parse(raw) } catch (e) { return false }
	if (d === null || typeof d !== "object" || typeof d.at !== "number" || Date.now() - d.at > 60000) return false
	if (typeof d.chars !== "string" || !Array.isArray(d.values)) return false
	var chars = "", vals = [], seen = {}
	for (var n = 0; n < d.chars.length && vals.length < 120; n++) {
		var ch = d.chars.charAt(n), v = Number(d.values[n])
		if (/\s/.test(ch) || seen[ch] === true || !isFinite(v)) continue
		seen[ch] = true
		chars += ch
		vals.push(Math.trunc(v))
	}
	if (!editCiphersMenuOpened) toggleEditCiphersMenu()
	ignoreDiarciticsCustom = d.fold !== false
	caseSensitiveCustom = d.cs === true
	var el = document.getElementById("diacrChkbox"); if (el !== null) el.innerHTML = ecIdmHTML()
	el = document.getElementById("caseSensChkbox"); if (el !== null) el.innerHTML = ecCsHTML()
	document.getElementById("custCipherNameInput").value = String(d.name || "").slice(0, 40)
	document.getElementById("custCipherCatInput").value = String(d.cat || "Custom").slice(0, 30)
	document.getElementById("custCipherAlphabet").value = chars
	document.getElementById("custCipherGlobVals").value = vals.join(",")
	ecStartSel = null
	createIndLetterControls()
	ecStartSync()
	ecCatSync()
	checkCustCipherName()
	return true
}

function ecStartSync() {
	var b = document.querySelectorAll("#ecStartBar [data-start]")
	for (var n = 0; n < b.length; n++) {
		if (b[n].getAttribute("data-start") === ecStartSel) b[n].setAttribute("aria-pressed", "true")
		else b[n].removeAttribute("aria-pressed")
	}
}

// category chips: the calculator's own categories, plus + New for a fresh one
function ecCatSync() {
	var box = document.getElementById("ecCats"), inp = document.getElementById("custCipherCatInput")
	if (box === null || inp === null) return
	var cur = inp.value.trim(), cats = cCat.slice(), o = "", known = false
	if (cats.indexOf("Custom") === -1) cats.unshift("Custom")
	for (var n = 0; n < cats.length; n++) {
		var on = cats[n] === cur
		if (on) known = true
		o += '<button type="button" class="ecChip'+(on ? ' ecChipOn' : '')+'" data-cat="'+escHtml(cats[n])+'" onclick="ecCatPick(this)">'+escHtml(cats[n])+'</button>'
	}
	var fresh = !known && (cur !== "" || inp.getAttribute("data-new") === "1")
	o += '<button type="button" class="ecChip ecChipAdd'+(fresh ? ' ecChipOn' : '')+'" onclick="ecCatNew()">+ New</button>'
	box.innerHTML = o
	inp.hidden = !fresh
}
function ecCatPick(btn) {
	var inp = document.getElementById("custCipherCatInput")
	inp.value = btn.getAttribute("data-cat"); inp.removeAttribute("data-new")
	ecCatSync()
}
function ecCatNew() {
	var inp = document.getElementById("custCipherCatInput")
	inp.value = ""; inp.setAttribute("data-new", "1")
	ecCatSync(); inp.focus()
}

function ecTogglePaste() {
	var p = document.getElementById("ecPaste")
	if (p !== null) p.hidden = !p.hidden
}

// + tile: a new character goes on the end, its value box ready to type in
function ecAddChar(inp) {
	var ch = inp.value.replace(/\s/g, "").substring(0, 1)
	if (ch === "") { inp.value = ""; return }
	var box = document.getElementById("custCipherAlphabet")
	box.value = box.value + ch
	createIndLetterControls()
	ecTry()
	var last = document.getElementById("chVal"+(box.value.length - 1))
	if (last !== null) { last.focus(); last.select() }
}

// × on a tile: take that character and its value out
function ecRemoveChar(id) {
	var box = document.getElementById("custCipherAlphabet"), vbox = document.getElementById("custCipherGlobVals")
	var chars = box.value.split(""), vals = vbox.value === "" ? [] : vbox.value.split(",")
	chars.splice(id, 1); vals.splice(id, 1)
	box.value = chars.join(""); vbox.value = vals.join(",")
	createIndLetterControls()
	ecTry()
}

// Try it: the phrase added up with the cypher as it stands, by the calculator's own sum
function ecTry() {
	var out = document.getElementById("ecTryOut"), inp = document.getElementById("ecTryInput")
	if (out === null || inp === null) return
	var chars = document.getElementById("custCipherAlphabet").value.split(""), codes = []
	for (var n = 0; n < chars.length; n++) codes.push(chars[n].charCodeAt(0))
	var vals = document.getElementById("custCipherGlobVals").value.split(",").map(function (e) { return parseInt(e, 10) || 0 }).slice(0, codes.length)
	if (inp.value === "" || codes.length === 0) { out.textContent = "0"; return }
	try {
		var t = new cipher("Try it", "Try it", 0, 0, 0, codes, vals, ignoreDiarciticsCustom, true, caseSensitiveCustom)
		out.textContent = t.calcGematria(inp.value)
	} catch (e) { out.textContent = "–" }
}

function conf_IDM() { // ignore diacritical marks
	ignoreDiarciticsCustom = !ignoreDiarciticsCustom // toggle
	createIndLetterControls() // update
	ecTry()
}

function conf_CS() { // case sensitive cipher
	caseSensitiveCustom = !caseSensitiveCustom // toggle
	createIndLetterControls() // update
	ecTry()
}

function checkCustCipherName() { // redraw add/update cipher button
	var custName = document.getElementById("custCipherNameInput").value.trim() // remove spaces from both ends
	var updFlag = false
	for (i = 0; i < cipherList.length; i++) {
		if (cipherList[i].cipherName == custName) { updFlag = true; break; }
	}

	var o = ""
	if (updFlag) { // cipher exists
		o += '<input class="ciphEditBtn ecDel" type="button" value="Delete cypher" onclick="deleteCipherAction()">'
		o += '<input class="ciphEditBtn" type="button" value="New random colour" onclick="addNewCipherAction(true)">'
		o += '<input class="ciphEditBtn ecGo" type="button" value="Update this cypher" onclick="addNewCipherAction()">'
		document.getElementById("custCipherButtonArea").innerHTML = o
	} else {
		o += '<input class="ciphEditBtn ecGo" type="button" value="Add new cypher" onclick="addNewCipherAction()">'
		document.getElementById("custCipherButtonArea").innerHTML = o
	}
}

function createIndLetterControls() {
	var alphabet = document.getElementById("custCipherAlphabet").value
	alphabet = alphabet.replace(/\t/g,"").replace(/ /g,"") // to lowercase, remove tabs and spaces
	if (!caseSensitiveCustom) alphabet = alphabet.toLowerCase()
	if (ignoreDiarciticsCustom) alphabet = alphabet.normalize('NFD').replace(/[\u0300-\u036f]/g, "") // remove diacritics
	document.getElementById("custCipherAlphabet").value = alphabet

	var customChars = alphabet.split("") // string to array
	// console.log(JSON.stringify(customChars))

	var alphabetValues = document.getElementById("custCipherGlobVals").value
	alphabetValues = alphabetValues.replace(/\t/g,",").replace(/ /g,",") // replace tabs and spaces with comma
	document.getElementById("custCipherGlobVals").value = alphabetValues

	var customVals = alphabetValues.split(",") // string to array
	if (customVals[0] == "" && customVals.length == 1) {
		customVals = [] // empty array
	} else {
		customVals = customVals.map(function (e) { return parseInt(e, 10); }) // parse string array as integer array to exclude quotes
	}

	// one tile per character: the character on top, its value under it
	var o = '<div class="ecGrid">'
	var tmpValues = []
	var curCharVal = 0
	for (i = 0; i < customChars.length; i++) {
		if (typeof customVals[i] !== 'undefined' && customVals[i] !== "" && !isNaN(customVals[i])) { // read from array if available
			curCharVal = customVals[i];
		} else {
			curCharVal = i+1 // use default values - 1,2,3...
			customVals[i] = curCharVal // add value
			tmpValues = customVals.join(",")
			document.getElementById("custCipherGlobVals").value = tmpValues // update box with new value
		}
		o += '<div class="ecTile">'
		o += '<input id="custChar'+i+'" type="text" autocomplete="off" oninput="changeIndLetter('+i+');ecTry()" class="custCharInd" value="'+escHtml(customChars[i])+'" aria-label="Character '+(i+1)+'">'
		o += '<input id="chVal'+i+'" type="text" inputmode="numeric" autocomplete="off" oninput="changeIndLetterValue('+i+');ecTry()" class="custCharIndValue" value="'+curCharVal+'" aria-label="Value of '+escHtml(customChars[i])+'">'
		o += '<button type="button" class="ecX" onclick="ecRemoveChar('+i+')" aria-label="Take out '+escHtml(customChars[i])+'" title="Take out">&#215;</button>'
		o += '</div>'
	}
	o += '<div class="ecTile ecPlus"><input id="ecNewChar" type="text" autocomplete="off" placeholder="+" oninput="ecAddChar(this)" aria-label="Add a character" title="Add a character"></div>'
	o += '</div>'

	document.getElementById("custCipherIndCtrls").innerHTML = o
	ecTry() // the Try it sum follows the grid
}

function changeIndLetterValue(id) { // update char value from individual input box
	var alphabetValues = document.getElementById("custCipherGlobVals").value
	var valArr = alphabetValues.split(",") // string to array
	valArr = valArr.map(function (e) { return parseInt(e, 10); }) // parse string array as integer array to exclude quotes

	var curIdVal = document.getElementById("chVal"+id+"").value // get value for current char
	valArr[id] = parseInt(curIdVal) // update value for current char

	tmpVal = JSON.stringify(valArr).slice(1,-1) // convert to string
	document.getElementById("custCipherGlobVals").value = tmpVal // update box with new values
}

function changeIndLetter(id) { // update char from individual box
	var curIdChar = document.getElementById("custChar"+id+"").value.substring(0,1) // get current char, to lowercase, one char only
	if (!caseSensitiveCustom) curIdChar = curIdChar.toLowerCase()
	if (ignoreDiarciticsCustom) curIdChar = curIdChar.normalize('NFD').replace(/[\u0300-\u036f]/g, "") // remove diacritics

	if (curIdChar !== "") { // if not empty
		document.getElementById("custChar"+id+"").value = curIdChar // replace box with first lowercase character

		var alphabet = document.getElementById("custCipherAlphabet").value
		var customChars = alphabet.split("") // string to array

		customChars[id] = curIdChar // update current char
		tmpChar = JSON.stringify(customChars).slice(1,-1).replace(/\"/g, "").replace(/,/g, "") // convert to string, remove brackets, remove quotes, commas
		document.getElementById("custCipherAlphabet").value = tmpChar // update box with new characters
	}
}

function addNewCipherAction(updCiphCol = false) { // update existing cipher if ID is specified
	var custName = document.getElementById("custCipherNameInput").value.trim()
	// console.log(custName)
	var custCat = document.getElementById("custCipherCatInput").value
	// both are written into the menus and tables as markup: drop what could
	// start a tag here, as a reload already does for saved ciphers
	if (typeof cipherSafeText === "function") { custName = cipherSafeText(custName); custCat = cipherSafeText(custCat) }
	// a renamed category (e.g. "Elizabethan") files under its current name now,
	// not as a revived tab that only moves on the next reload
	if (typeof canonicalCipherCategory === "function") custCat = canonicalCipherCategory(custCat)

	var alphabet = document.getElementById("custCipherAlphabet").value
	var charsArr = []; var tmp = 0 // array with charcodes
	alphabet = alphabet.split("")

	for (i = 0; i < alphabet.length; i++) {
		tmp = alphabet[i].replace(/\"/g, "").charCodeAt(0) // remove quotes, get charcode
		charsArr.push(tmp)
	}
	// console.log(charsArr)

	var alphabetValues = document.getElementById("custCipherGlobVals").value
	var valArr = alphabetValues.split(",") // string to array
	valArr = valArr.map(function (e) { return parseInt(e, 10); }) // parse string array as integer array to exclude quotes
	valArr = valArr.splice(0, charsArr.length) // use assigned values only (remove all extra)
	// console.log(valArr)

	// a newly shipped name always means the shipped cipher: saving different
	// values under it makes the member's own "<name> (custom)" instead, and
	// saving the shipped table itself builds the shipped cipher, so a typed
	// category or input setting can't ride along under the canonical name
	var canonicalDef = null
	if (typeof isCanonicalCipherName === "function" && isCanonicalCipherName(custName)) {
		var shippedDef = builtinCipherDef(custName)
		if (shippedDef !== null) {
			if (!sameCipherTable({ cArr: charsArr, vArr: valArr }, shippedDef)) custName = customCipherName(custName)
			else { canonicalDef = shippedDef; custCat = shippedDef[1] }
		}
	}

	// check if cipher has to be replaced/updated
	var replaceID = -1
	for (i = 0; i < cipherList.length; i++) {
		if (cipherList[i].cipherName == custName) { replaceID = i; break; } // if name matches existing cipher
	}

	resetColorControls() // reset color changes (otherwise they become permanent)
	var custCipher
	if (replaceID > -1) { // cipher needs to be updated (retain colors)
		if (!updCiphCol) { custCipher = new cipher(custName, custCat, cipherList[replaceID].H, cipherList[replaceID].S, cipherList[replaceID].L, charsArr, valArr, ignoreDiarciticsCustom, true, caseSensitiveCustom) }
		else { custCipher = new cipher(custName, custCat, getRndIndex(rndCol.H), getRndIndex(rndCol.S), getRndIndex(rndCol.L), charsArr, valArr, ignoreDiarciticsCustom, true, caseSensitiveCustom) }
		// shipped cipher: keep only the colour chosen above and its on/off state
		if (canonicalDef !== null) custCipher = shippedCipherWithState(canonicalDef, custCipher.H, custCipher.S, custCipher.L, cipherList[replaceID].enabled)
		if (cipherList[replaceID].cipherCategory == custCat) { // same category
			cipherList[replaceID] = custCipher // replace existing cipher
		} else if (cCat.indexOf(custCat) > -1) { // other existing category
			cipherList.splice(replaceID, 1) // remove original cipher first
			for (i = cipherList.length-1; i > -1; i--) { // go in reverse order
				// insert after last cipher in that category
				if (cipherList[i].cipherCategory == custCat) { cipherList.splice(i+1, 0, custCipher); break; }
			}
		} else if (cCat.indexOf(custCat) == -1) { // new category
			cipherList.splice(replaceID, 1) // remove original cipher first
			cipherList.push(custCipher) // add new cipher in the end of array
		}
	} else { // use random colors
		// custCipher = new cipher(custName, custCat, rndInt(0, 360), rndInt(0, 68), rndInt(53, 67), charsArr, valArr, ignoreDiarciticsCustom, true, caseSensitiveCustom)
		custCipher = new cipher(custName, custCat, getRndIndex(rndCol.H), getRndIndex(rndCol.S), getRndIndex(rndCol.L), charsArr, valArr, ignoreDiarciticsCustom, true, caseSensitiveCustom)
		if (canonicalDef !== null) custCipher = shippedCipherWithState(canonicalDef, custCipher.H, custCipher.S, custCipher.L, custCipher.enabled)
		if (cCat.indexOf(custCat) > -1) { // existing category
			for (i = cipherList.length-1; i > -1; i--) { // go in reverse order
				// insert after last cipher in that category
				if (cipherList[i].cipherCategory == custCat) { cipherList.splice(i+1, 0, custCipher); break; }
			}
		} else { // new category
			cipherList.push(custCipher) // add new cipher in the end of array
		}
	}

	initCalcCustCiph() // update
}

function deleteCipherAction() {
	var curCiphName = document.getElementById("custCipherNameInput").value.trim() // remove spaces
	resetColorControls() // reset color changes (otherwise they become permanent)
	for (i = 0; i < cipherList.length; i++) { // get cipher ID
		if (cipherList[i].cipherName == curCiphName) { cipherList.splice(i,1); break; } // remove cipher
	}
	initCalcCustCiph() // update
}

function initCalcCustCiph(editorOpened = true) {
	document.getElementById("calcOptionsPanel").innerHTML = "" // clear menu panel
	// reinit, create menus
	initCiphers(false) // don't alter default ciphers
	createCalcMenus()
	// update tables
	updateTables() 
	if (editorOpened) checkCustCipherName() // redraw add/update custom cipher button
	if (userDBlive.length !== 0) { // restore controls if live database is loaded
		$("#queryDBbtn").removeClass("hideValue") // display query button
		$("#clearDBqueryBtn").removeClass("hideValue") // clear button
		$("#unloadDBBtn").removeClass("hideValue") // unload database button
		$("#btn-export-db-query").removeClass("hideValue") // export button
		$("#liveDBOption").addClass("hideValue") // hide "Live Database Mode"
	}
}