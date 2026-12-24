// ============================ Encoding ============================

var encodingMode = 0 // 0 - syllables, 1 - use database (1 phrase), 2 - use database (2 phrases)
var encOddLength = false // use odd letters for syllable mode
var encSylMaxPhrases = 10 // max phrases to generate for syllable mode
var encDefAlphArr = ["a","b","c","d","e","f","g","h","i","j","k","l","m","n","o","p","q","r","s","t","u","v","w","x","y","z"]
var encDefVowArr = ["a","e","i","o","u","y"]
var encDefExcLetArr = ["q","z","j","x"]
var encPrevAlphStr = JSON.stringify(encDefAlphArr).replace(/"/g, "").slice(1,-1) // store previously defined alphabet
var encPrevVowStr = JSON.stringify(encDefVowArr).replace(/"/g, "").slice(1,-1)
var encPrevExcLetStr = JSON.stringify(encDefExcLetArr).replace(/"/g, "").slice(1,-1)

// ==================================================================

function toggleEncodingMenu(updateEncMenu = false, clearValues = false) {
	if (!encodingMenuOpened || updateEncMenu == true) {
		if (!updateEncMenu) closeAllOpenedMenus()
		encodingMenuOpened = true
		document.getElementById('queryDBbtn').disabled = true // disable Query button while menu is open
		if (userDBlive.length == 0) { // allow buttons for syllable mode
			document.getElementById('clearDBqueryBtn').classList.remove("hideValue")
			document.getElementById('btn-export-db-query').classList.remove("hideValue")
		}
		// Redrawn 16 Dec 2026 (Cyphers platform): target
		// tiles with steppers, the three sources as one joined bar, and one letter
		// keyboard for the alphabet, vowel and exclude lists. Every field keeps its
		// id and handler (encCiphVal0.., chkbox_useSylEnc, chkbox_useDB1Phr,
		// chkbox_useDB2Phr, chkbox_encOddLength, encMaxPhrases, encAlphabetBox,
		// encVowelsBox, encExcludeBox); the three lists are still the source the
		// encoder reads, the keyboard only writes them.
		var o = '<div class="colorControlsBG calcTool enTool">'
		o += '<input class="closeMenuBtn" type="button" value="&#215;" onclick="closeAllOpenedMenus()">'
		o += '<div class="ctTitle">Encoding</div>'
		o += '<div class="ctSub">The calculator backwards: give it the totals you want, and it finds phrases that add up to them.</div>'
		o += '<div class="ctHead ctFirst"><span class="ctN">1</span>Target values<span class="ctHint">0 means any</span></div>'

		o += '<div id="encCipherTable" class="enGrid">'
		if (updateEncMenu) o = ''
		for (i = 0; i < cipherList.length; i++) {
			if (cipherList[i].enabled == true) { // for each enabled cipher
				var chkVal = (document.getElementById('encCiphVal'+i) !== null) ? document.getElementById('encCiphVal'+i).value : 0
				chkVal = (clearValues) ? 0 : chkVal // clear values
				var nameCol = optColoredCiphers ? ' style="color: hsl('+cipherList[i].H+' '+cipherList[i].S+'% '+cipherList[i].L+'%)"' : ''
				o += '<div class="enTile" data-enc="'+i+'"><div class="enName"'+nameCol+'>'+cipherList[i].cipherName+'</div>'
				o += '<div class="ctStep"><button type="button" tabindex="-1" onclick="encStep(&quot;encCiphVal'+i+'&quot;, -1)" aria-label="Less">&#8722;</button>'
				o += '<input type="text" inputmode="numeric" autocomplete="off" value="'+escHtml(chkVal)+'" class="colSlider" id="encCiphVal'+i+'" oninput="encTileSync()" aria-label="Target for '+escHtml(cipherList[i].cipherName)+'">'
				o += '<button type="button" tabindex="-1" onclick="encStep(&quot;encCiphVal'+i+'&quot;, 1)" aria-label="More">+</button></div></div>'
			}
		}
		if (updateEncMenu) { document.getElementById('encCipherTable').innerHTML = o; encTileSync(); return; } // update available ciphers
		o += '</div>'

		o += '<div class="enFill">'
		o += '<input id="readValEncButton" class="intBtn ctBtn" type="button" value="Fill from the phrase box" onclick="readEncodingValues();encTileSync()" title="Fill the targets with the totals of whatever is in the phrase box (Read Values)">'
		o += '<input id="subtractEncButton" class="intBtn ctBtn" type="button" value="Take the phrase off" onclick="subtractEncodingValues();encTileSync()" title="Take the phrase box totals off the targets, to see what is still needed (Subtract Values)">'
		o += '<span class="enFillEnd"><button type="button" class="ctLink" id="clearEncButton" onclick="toggleEncodingMenu(true, true)" title="Set every target back to 0, keeping your other settings">Clear values</button>'
		o += '<button type="button" class="ctLink" id="resetEncButton" onclick="resetEncodingValues()" title="Reset the targets and the letters to the defaults">Reset all settings</button></span>'
		o += '</div>'

		var prevAlphStr = (encPrevAlphStr.length > 0) ? encPrevAlphStr : JSON.stringify(encDefAlphArr).replace(/"/g, "").slice(1,-1)
		var prevVowStr = (encPrevVowStr.length > 0) ? encPrevVowStr : JSON.stringify(encDefVowArr).replace(/"/g, "").slice(1,-1)
		var prevExcStr = (encPrevExcLetStr.length > 0) ? encPrevExcLetStr : JSON.stringify(encDefExcLetArr).replace(/"/g, "").slice(1,-1)

		var SylChkState = (encodingMode == 0) ? " checked" : "";
		var DBChkState = (encodingMode == 1) ? " checked" : "";
		var DBAltChkState = (encodingMode == 2) ? " checked" : "";
		var OddLetChkState = (encOddLength) ? " checked" : "";
		var SylParamChkState = (encodingMode > 0) ? " disabled" : "";

		o += '<div class="ctHead"><span class="ctN">2</span>Where phrases come from</div>'
		o += '<div class="calmSeg enSrc">'
		o += '<label class="calmSegOpt" title="Search the loaded word database for a single phrase that hits your targets"><input type="checkbox" id="chkbox_useDB1Phr" onclick="setEncodingMode(1)"'+DBChkState+'>Database &#183; 1 phrase</label>'
		o += '<label class="calmSegOpt" title="Search the database for two phrases that together hit your targets"><input type="checkbox" id="chkbox_useDB2Phr" onclick="setEncodingMode(2)"'+DBAltChkState+'>Database &#183; 2 phrases</label>'
		o += '<label class="calmSegOpt" title="Build pronounceable made-up words from syllables"><input type="checkbox" id="chkbox_useSylEnc" onclick="setEncodingMode(0)"'+SylChkState+'>Made-up words</label>'
		o += '</div>'

		o += '<div class="enWords" id="encWordsBox"'+(encodingMode > 0 ? ' hidden' : '')+'>'
		o += '<div class="enWordRow">'
		o += '<label class="ctSw"><input type="checkbox" id="chkbox_encOddLength"'+OddLetChkState+SylParamChkState+' onclick="encOddLength = !encOddLength"><i></i>Odd length</label>'
		o += '<span class="enPhr"><span class="ctLbl">Phrases</span><span class="ctStep">'
		o += '<button type="button" tabindex="-1" onclick="encStep(&quot;encMaxPhrases&quot;, -1, 0, 50)" aria-label="Fewer">&#8722;</button>'
		o += '<input type="number" step="1" min="0" max="50" value="'+encSylMaxPhrases+'" id="encMaxPhrases" class="colSlider" oninput="encSylMaxPhrases = document.getElementById(&quot;encMaxPhrases&quot;).value; encModernSync()"'+SylParamChkState+' aria-label="How many phrases">'
		o += '<button type="button" tabindex="-1" onclick="encStep(&quot;encMaxPhrases&quot;, 1, 0, 50)" aria-label="More">+</button></span></span>'
		o += '</div>'
		o += '<div class="ctLbl">Letters to build with <span class="enTap">&#183; tap a letter to switch it</span></div>'
		o += '<div class="enKeys" id="encKeys"></div>'
		o += '<div class="enLegend"><span><i></i>Used</span><span><i class="enLgV"></i>Vowel</span><span><i class="enLgX"></i>Left out</span>'
		o += '<input id="encNewKey" class="ctField enAdd" type="text" autocomplete="off" placeholder="+ Add a character" oninput="encAddKey(this)">'
		o += '<button type="button" class="ctLink" onclick="encToggleLists()">Type the lists instead</button></div>'
		o += '<div class="enLists" id="encLists" hidden>'
		o += '<div class="enListRow"><span class="ctLbl">Alphabet</span><input type="text" autocomplete="off" placeholder="a,b,c,d,e,f" value="'+escHtml(prevAlphStr)+'" class="colSlider ctField" id="encAlphabetBox" oninput="encPrevAlphStr = document.getElementById(&quot;encAlphabetBox&quot;).value; encKeysDraw()"'+SylParamChkState+'></div>'
		o += '<div class="enListRow"><span class="ctLbl">Vowels</span><input type="text" autocomplete="off" placeholder="a,e,i,o,u,y" value="'+escHtml(prevVowStr)+'" class="colSlider ctField" id="encVowelsBox" oninput="encPrevVowStr = document.getElementById(&quot;encVowelsBox&quot;).value; encKeysDraw()"'+SylParamChkState+'></div>'
		o += '<div class="enListRow"><span class="ctLbl">Leave out</span><input type="text" autocomplete="off" placeholder="q,z,j,x" value="'+escHtml(prevExcStr)+'" class="colSlider ctField" id="encExcludeBox" oninput="encPrevExcLetStr = document.getElementById(&quot;encExcludeBox&quot;).value; encKeysDraw()"'+SylParamChkState+'></div>'
		o += '</div>'
		o += '</div>' // encWordsBox

		o += '<div class="ctHead"><span class="ctN">3</span>Generate</div>'
		o += '<div class="enGen"><span class="ctHint2" id="encGenNote"></span>'
		o += '<input id="startEncButton" class="intBtn ctBtn ctGo" type="button" value="Find phrases" onclick="encodeGematria()" title="Search for phrases that add up to the target values"></div>'

		o += '</div>' // colorControlsBG
		document.getElementById("dateCalcMenuArea").innerHTML = o
		encModernSync()
	} else {
		document.getElementById("dateCalcMenuArea").innerHTML = "" // close Encoding menu
		if (userDBlive.length == 0) {
			document.getElementById('clearDBqueryBtn').classList.add("hideValue")
			document.getElementById('btn-export-db-query').classList.add("hideValue")
		}
		document.getElementById('queryDBbtn').disabled = false // enable Query button
		clearDatabaseQueryTable(); encodingMenuOpened = false
	}
}

function setEncodingMode(val) {
	encodingMode = val
	if (val == 0) {
		document.getElementById('chkbox_useSylEnc').checked = true
		document.getElementById('chkbox_useDB1Phr').checked = false
		document.getElementById('chkbox_useDB2Phr').checked = false
		document.getElementById('chkbox_encOddLength').disabled = false
		document.getElementById('encMaxPhrases').disabled = false
		document.getElementById('encAlphabetBox').disabled = false
		document.getElementById('encVowelsBox').disabled = false
		document.getElementById('encExcludeBox').disabled = false
	} else if (val == 1) {
		document.getElementById('chkbox_useSylEnc').checked = false
		document.getElementById('chkbox_useDB1Phr').checked = true
		document.getElementById('chkbox_useDB2Phr').checked = false
		document.getElementById('chkbox_encOddLength').disabled = true
		document.getElementById('encMaxPhrases').disabled = true
		document.getElementById('encAlphabetBox').disabled = true
		document.getElementById('encVowelsBox').disabled = true
		document.getElementById('encExcludeBox').disabled = true
	} else if (val == 2) {
		document.getElementById('chkbox_useSylEnc').checked = false
		document.getElementById('chkbox_useDB1Phr').checked = false
		document.getElementById('chkbox_useDB2Phr').checked = true
		document.getElementById('chkbox_encOddLength').disabled = true
		document.getElementById('encMaxPhrases').disabled = true
		document.getElementById('encAlphabetBox').disabled = true
		document.getElementById('encVowelsBox').disabled = true
		document.getElementById('encExcludeBox').disabled = true
	}
	encModernSync()
}

function resetEncodingValues() {
	var i, tmpBox
	setEncodingMode(0)
	encSylMaxPhrases = 10
	document.getElementById('encMaxPhrases').value = 10
	encOddLength = false
	document.getElementById('chkbox_encOddLength').checked = false
	encPrevAlphStr = ""; encPrevVowStr = ""; encPrevExcLetStr = ""
	document.getElementById('encAlphabetBox').value = JSON.stringify(encDefAlphArr).replace(/"/g, "").slice(1,-1)
	document.getElementById('encVowelsBox').value = JSON.stringify(encDefVowArr).replace(/"/g, "").slice(1,-1)
	document.getElementById('encExcludeBox').value = JSON.stringify(encDefExcLetArr).replace(/"/g, "").slice(1,-1)
	for (i = 0; i < cipherList.length; i++) { // reset values
		tmpBox = document.getElementById('encCiphVal'+i)
		if (tmpBox !== null) tmpBox.value = "0"
	}
	encModernSync()
}

// ---- the redrawn Encoding controls (16 Dec 2026) -----------------------

// bring the tiles, the words box, the keyboard and the note in line
function encModernSync() {
	var box = document.getElementById("encWordsBox")
	if (box === null) return
	box.hidden = encodingMode > 0
	var note = document.getElementById("encGenNote")
	if (note !== null) {
		var n = document.getElementById("encMaxPhrases")
		if (encodingMode == 1) note.textContent = "Searches the loaded word database for one phrase that hits every target you set."
		else if (encodingMode == 2) note.textContent = "Searches the loaded word database for two phrases that together hit every target."
		else note.textContent = "Finds up to "+(n !== null ? n.value : encSylMaxPhrases)+" made-up phrases that hit every target you set."
	}
	encKeysDraw()
	encTileSync()
}

// a target that counts (not 0) gets a green edge
function encTileSync() {
	var t = document.querySelectorAll(".enTool .enTile")
	for (var n = 0; n < t.length; n++) {
		var inp = t[n].querySelector("input")
		var v = inp === null ? "0" : inp.value.trim()
		t[n].classList.toggle("enSet", v !== "0" && v !== "")
	}
}

// − and + beside a number box: change it and run the box's own handler
function encStep(id, d, min, max) {
	var el = document.getElementById(id)
	if (el === null || el.disabled) return
	var v = (Number(el.value) || 0) + d
	if (typeof min === "number") v = Math.max(min, v)
	if (typeof max === "number") v = Math.min(max, v)
	el.value = v
	el.dispatchEvent(new Event("input"))
}

function encListOf(id) {
	var el = document.getElementById(id)
	if (el === null) return []
	return el.value.split(",").map(function (t) { return t.trim() }).filter(function (t) { return t !== "" })
}

function encSetList(id, list) {
	var el = document.getElementById(id)
	if (el === null) return
	el.value = list.join(",")
	el.dispatchEvent(new Event("input")) // stores encPrev*Str and redraws the keys
}

// a key's state, read from the three lists the encoder uses
function encKeyState(k, alph, vow, exc) {
	if (exc.indexOf(k) > -1 || alph.indexOf(k) === -1) return "out"
	return (vow.indexOf(k) > -1) ? "vow" : "use"
}

function encKeysDraw() {
	var box = document.getElementById("encKeys")
	if (box === null) return
	var alph = encListOf("encAlphabetBox"), vow = encListOf("encVowelsBox"), exc = encListOf("encExcludeBox")
	var keys = "abcdefghijklmnopqrstuvwxyz".split("")
	var extra = alph.concat(vow, exc)
	for (var n = 0; n < extra.length; n++) if (keys.indexOf(extra[n]) === -1) keys.push(extra[n])
	var names = { use: "used", vow: "a vowel", out: "left out" }, o = ""
	for (n = 0; n < keys.length; n++) {
		var st = encKeyState(keys[n], alph, vow, exc)
		o += '<button type="button" class="enKey enKey_'+st+'" data-k="'+escHtml(keys[n])+'" onclick="encKeyCycle(this)" aria-label="'+escHtml(keys[n])+', '+names[st]+'">'+escHtml(keys[n])+'</button>'
	}
	box.innerHTML = o
}

// tap a letter: used, then vowel, then left out, then used again
function encKeyCycle(btn) {
	var k = btn.getAttribute("data-k")
	var alph = encListOf("encAlphabetBox"), vow = encListOf("encVowelsBox"), exc = encListOf("encExcludeBox")
	var st = encKeyState(k, alph, vow, exc)
	var drop = function (list) { var at = list.indexOf(k); if (at > -1) list.splice(at, 1) }
	if (st === "use") { vow.push(k); drop(exc) }
	else if (st === "vow") { drop(vow); exc.push(k) }
	else { if (alph.indexOf(k) === -1) alph.push(k); drop(vow); drop(exc) }
	encSetList("encAlphabetBox", alph); encSetList("encVowelsBox", vow); encSetList("encExcludeBox", exc)
	var again = document.querySelector('#encKeys [data-k="'+(window.CSS && CSS.escape ? CSS.escape(k) : k)+'"]')
	if (again !== null) again.focus()
}

// + Add a character: it joins the alphabet as a used letter
function encAddKey(inp) {
	var ch = inp.value.replace(/[\s,]/g, "").substring(0, 1)
	inp.value = ""
	if (ch === "") return
	var alph = encListOf("encAlphabetBox")
	if (alph.indexOf(ch) === -1) { alph.push(ch); encSetList("encAlphabetBox", alph) }
	var exc = encListOf("encExcludeBox"), at = exc.indexOf(ch)
	if (at > -1) { exc.splice(at, 1); encSetList("encExcludeBox", exc) }
}

function encToggleLists() {
	var l = document.getElementById("encLists")
	if (l !== null) l.hidden = !l.hidden
}

function subtractEncodingValues() {
	var i, elmt
	for (i = 0; i < cipherList.length; i++) {
		elmt = document.getElementById('encCiphVal'+i)
		if (elmt !== null) { // read value from encoding menu if available
			elmt.value = elmt.value - gemForMatching(cipherList[i], sVal()) // gematria of text inside phrase box
		}
	}
	phraseBoxKeypress(46) // clear box
}

function readEncodingValues() {
	var i, elmt
	for (i = 0; i < cipherList.length; i++) {
		elmt = document.getElementById('encCiphVal'+i)
		if (elmt !== null && cipherList[i].enabled) { // if element exists and cipher is enabled
			elmt.value = gemForMatching(cipherList[i], sVal()) // get gematria of phrase box for that cipher
		}
	}
	phraseBoxKeypress(46) // clear box
}

function displayEncodingResults() {
	$("#calcMain").addClass("splitInterface") // split screen

	if (document.getElementById("queryArea") == null) { // create div if it doesn't exist
		var o = '<div id="queryArea"></div>'
		$(o).appendTo('body');
	}

	gemArr = []; gemArrCiph = []
	for (i = 0; i < cipherList.length; i++) {
		if (cipherList[i].enabled) {
			curEncCiphVal = document.getElementById("encCiphVal"+i).value
			gemArr.push(curEncCiphVal) // load values from encoder for enabled ciphers
			gemArrCiph.push(i) // indices of enabled ciphers
		}
	}

	var tWidth = 202 + 58*gemArrCiph.length // 2x1px outer borders + phrase cell and amount of ciphers
	$("#queryArea").css("min-width", tWidth) // set initial/minimal width for the table
	$("#queryArea").css("width", tWidth) // set initial/minimal width for the table
	updateDatabaseQueryTable(0,dbPageItems)
}

// ==================================================================

function calcEncMatchProb(nOfMatches, dbSize, halfSize = true) { // calculate match probability
	var dbPairs = (halfSize) ? (1 + dbSize) * dbSize / 2 : dbSize * dbSize // number of paired phrases
	var prob = (nOfMatches / dbPairs).toFixed(8)
	return nOfMatches+'/'+dbPairs+' combinations; '+prob+'%'
}

function getRandomInt(max) { // for 3 -> 0, 1 or 2
	return Math.floor(Math.random() * Math.floor(max));
}

function encodeGematria(n_phr, encCiphValsArr, encCiphIndArr, exclude = []) {
	var i, n, encDB, solution
	queryResult = []
	queryResultInitial = []

	if (encodingMode == 0) { // use syllables

		if (document.getElementById("encMaxPhrases") !== null) {
			n_phr = document.getElementById("encMaxPhrases").value // element exists
		}

		// encCiphValsArr, encCiphIndArr
		encCiphValsArr = []; encCiphIndArr = []
		for (i = 0; i < cipherList.length; i++) {
			curEncCiphVal = document.getElementById("encCiphVal"+i)
			if (curEncCiphVal !== null && curEncCiphVal.value !== '0') { // if element exists, non zero value
				encCiphIndArr.push(i) // add cipher index
				curVal = (curEncCiphVal.value == "-0") ? 0 : curEncCiphVal.value // use '-0' to match to zero
				encCiphValsArr.push(Number(curEncCiphVal.value)) // add cipher value
			}
		}

		if (encCiphIndArr.length == 0) return // no values were specified

		// exclude letters
		if (document.getElementById('encExcludeBox') !== null) { // exclude letters
			encPrevExcLetStr = document.getElementById('encExcludeBox').value.replace(/ /g, '').split(',')
		}
		encodingInitSyllables() // build syllables

		// find solutions
		for (i = 0; i < n_phr; i++) {
			solution = encodingFindSylMatch(encCiphValsArr, encCiphIndArr)
			solution = (optGemSubstitutionMode) ? solution.trim()+' [<a href="https://new.wordsmith.org/anagram/anagram.cgi?anagram='+solution.trim()+'&language=english&t=0&d=3&include=&exclude=&n=&m=&a=n&l=n&q=n&k=1&source=adv" target="_blank" rel="noopener noreferrer nofollow">anagram</a>]' : solution.trim()
			queryResult.push(solution) // add phrase, remove spaces
		}
		queryResultInitial = [...queryResult] // save matches
		displayEncodingResults()
		return
	}

	if (encodingMode == 1) { // use live database for matching (1 phrase)

		if (userDBlive.length == 0) {
			displayCalcNotification("Live Database is not loaded!", 2500)
			return
		}

		encDB = [] // use database without comments
		for (i = 0; i < userDBlive.length; i++) encDB.push(userDBlive[i].replace(/\[.+\]/g, '').trim())

		// prepare arrays with cipher indices and values to be matched
		var encCiphValsArr = []; var encCiphIndArr = []; var curVal
		for (i = 0; i < cipherList.length; i++) {
			curEncCiphVal = document.getElementById("encCiphVal"+i)
			if (curEncCiphVal !== null && curEncCiphVal.value !== '0') { // if element exists, non zero value
				encCiphIndArr.push(i) // add cipher index
				curVal = (curEncCiphVal.value == "-0") ? 0 : curEncCiphVal.value // use '-0' to match to zero
				encCiphValsArr.push(Number(curEncCiphVal.value)) // add cipher value
			}
		}

		if (encCiphIndArr.length == 0) return // no values were specified

		var word = sVal() // value in phrase box
		var wordDisp = word.split(';') // split phrase to insert in different positions
		while (wordDisp.length < 2) wordDisp.push('') // min length of 2
		wordDisp.slice(0,2) // leave 2 items (start, length)
		word = (wordDisp[0]+' ... '+wordDisp[1]).trim() // not used for calculation

		var tmpPhr; var phrCount = 0
		dbPhrase:
		for (i = 0; i < encDB.length; i++) { // for each line in live database
			tmpPhr = wordDisp[0]+' '+encDB[i]+' '+wordDisp[1] // "start;end" -> "start phrase end"
			for (n = 0; n < encCiphIndArr.length; n++) { // for each specified cipher
				if ( cipherList[encCiphIndArr[n]].calcGematria(tmpPhr) !== encCiphValsArr[n]) continue dbPhrase // if phrase doesn't match value try next DB item
			}
			/*console.log(word+' '+tmpPhr[0]+'\n'+
				'encCiphIndArr: '+JSON.stringify(encCiphIndArr)+'\n'+
				'encCiphValsArr: '+JSON.stringify(encCiphValsArr)+'\n'+
				'tmpPhr: '+JSON.stringify(tmpPhr)+'\n'
			)*/
			queryResult.push(tmpPhr.trim()) // add phrase, remove spaces (start, end)
			phrCount++
		}

		var o = ''
		for (n = 0; n < encCiphIndArr.length; n++) {
			o += encCiphValsArr[n] + ' ' + cipherList[encCiphIndArr[n]].cipherName + '\n'
		}
		o += '    ' + phrCount + ' results (Phrase Box: "' + word + '")'
		console.log(o)

		displayCalcNotification(phrCount+" results", 2500)

		queryResultInitial = [...queryResult] // save matches
		displayEncodingResults()
		return
	}

	if (encodingMode == 2) { // use live database for matching (2 phrases)

		if (userDBlive.length == 0) {
			displayCalcNotification("Live Database is not loaded!", 2500)
			return
		}

		encDB = [] // use live database without comments
		for (i = 0; i < userDBlive.length; i++) encDB.push(userDBlive[i].replace(/\[.+\]/g, '').trim())

		// prepare arrays with cipher indices and values to be matched
		var encCiphValsArr = ['-']; var encCiphIndArr = []
		for (i = 0; i < cipherList.length; i++) {
			curEncCiphVal = document.getElementById("encCiphVal"+i)
			if (curEncCiphVal !== null && curEncCiphVal.value !== '0') { // if element exists, non zero value
				encCiphIndArr.push(i) // add cipher index
				curVal = (curEncCiphVal.value == "-0") ? 0 : curEncCiphVal.value // use '-0' to match to zero
				encCiphValsArr.push(Number(curEncCiphVal.value)) // add cipher value
			}
		}

		if (encCiphIndArr.length == 0) return

		const negValMode = (() => { // allow temporary phrase value to exceed final value
			var i, n;
			for (i = 0; i < encCiphIndArr.length; i++) { // for specified ciphers
				for (n = 0; n < cipherList[encCiphIndArr[i]].vArr.length; n++) { // if any cipher has negative values
					if (cipherList[encCiphIndArr[i]].vArr[n] < 0) return true // const is true
				}
			}
			return false // no negative value ciphers
		})();

		var word = sVal() // value in phrase box
		var wordDisp = word.split(';') // split phrase to insert in different positions
		while (wordDisp.length < 3) wordDisp.push('') // min length of 3
		wordDisp.slice(0,3)
		word = (wordDisp[0]+' '+wordDisp[1]+' '+wordDisp[2]).trim() // leave 3 items (beginning, middle, end)

		// calculate live database only for matched ciphers
		var tmpArr = []
		userDB = [] // reset database values

		if (negValMode) { // calculate final value only then return (no performance optimizations)
			var p; var phrCount = 0
			if (optGemSubstitutionMode) {
				for (i = 0; i < encDB.length; i++) { // for each phrase in database
					secondPhraseNS:
					for (p = i; p < encDB.length; p++) { // second phrase from database (next only)
						for (n = 1; n < encCiphValsArr.length; n++) {
							if (cipherList[encCiphIndArr[n-1]].calcGematria(wordDisp[0] + encDB[i] + wordDisp[1] + encDB[p] + wordDisp[2]) == encCiphValsArr[n]) { // exact match
								// keep checking values for other ciphers
							} else {
								continue secondPhraseNS // try next second phrase
							}
						}
						queryResult.push((wordDisp[0]+' '+encDB[i]+' '+wordDisp[1]+' '+encDB[p]+' '+wordDisp[2]).trim().replace(/ +/g, ' ')) // exact match, add phrase (phrase box, first phrase, second phrase)
						phrCount++
					}
				}
			} else { // multiplicative mode, no n/2 optimization
				var p; var phrCount = 0
				for (i = 0; i < encDB.length; i++) { // for each phrase in database
					secondPhraseNM:
					for (p = 0; p < encDB.length; p++) { // second phrase from database
						for (n = 1; n < encCiphValsArr.length; n++) {
							if (cipherList[encCiphIndArr[n-1]].calcGematria(wordDisp[0] + encDB[i] + wordDisp[1] + encDB[p] + wordDisp[2]) == encCiphValsArr[n]) { // exact match
								// keep checking values for other ciphers
							} else {
								continue secondPhraseNM // try next second phrase
							}
						}
						queryResult.push((wordDisp[0]+' '+encDB[i]+' '+wordDisp[1]+' '+encDB[p]+' '+wordDisp[2]).trim().replace(/ +/g, ' ')) // exact match, add phrase (phrase box, first phrase, second phrase)
						phrCount++
					}
				}
			}

			var o = ''
			for (n = 0; n < encCiphIndArr.length; n++) {
				o += encCiphValsArr[n+1] + ' ' + cipherList[encCiphIndArr[n]].cipherName + '\n'
			}
			o += '    ' + phrCount + ' results (Phrase Box: "' + word + '"; ' + calcEncMatchProb(phrCount, userDBlive.length, false) + ')'
			console.log(o)

			displayCalcNotification(phrCount+" results", 2500)

			queryResultInitial = [...queryResult] // save matches
			displayEncodingResults()
			return // ignore the code below
		}

		if (optGemSubstitutionMode || wordDisp[0] == "") { // if substitution mode or first manual word not defined
			for (i = 0; i < encDB.length; i++) {
				tmpArr = [] // reset
				tmpArr.push(encDB[i]) // add phrase
				for (n = 0; n < encCiphIndArr.length; n++) { // for each matched cipher
					tmpArr.push(cipherList[encCiphIndArr[n]].calcGematria(encDB[i])) // calculate gematria value
				}
				userDB.push(tmpArr) // add row with phrase and gematria for enabled ciphers
			}
			var wordGemArr = [word] // calculate phrase box value (substitution mode only)
			for (i = 0; i < encCiphIndArr.length; i++) {
				wordGemArr.push( cipherList[encCiphIndArr[i]].calcGematria(word) )  // ["encoding", 71, 44]
			}
		}

		if (optGemSubstitutionMode) {
			var curGem, curGem2, p; var phrCount = 0
			firstPhrase:
			for (i = 0; i < userDB.length; i++) { // for each phrase in database
				curGem = [...userDB[i]] // load gematria of phrase
				for (n = 1; n < wordGemArr.length; n++) {
					if (curGem[n] + wordGemArr[n] < encCiphValsArr[n]) { // if total is less than matched value
						curGem[n] += wordGemArr[n] // add gematria of phrase box to current phrase for each matched cipher
					} else {
						continue firstPhrase // mismatch, check next phrase
					}
				}
				secondPhrase:
				for (p = i; p < userDB.length; p++) { // for each next phrase in database (total of two phrases)
					curGem2 = [...curGem] // copy of first phrase + phrase box gematria
					for (n = 1; n < userDB[p].length; n++) { // for all gematria values for that phrase
						if (curGem2[n] + userDB[p][n] == encCiphValsArr[n]) { // if total is equal to matched value
							curGem2[n] += userDB[p][n] // add gematria of 2nd phrase to current gematria array
						} else {
							continue secondPhrase // mismatch, check next 2nd phrase
						}
					}
					queryResult.push((wordDisp[0]+' '+curGem[0]+' '+wordDisp[1]+' '+userDB[p][0]+' '+wordDisp[2]).trim().replace(/ +/g, ' ')) // exact match, add phrase (phrase box, first phrase, second phrase)
					phrCount++
				}
			}
		} else if (!optGemSubstitutionMode && wordDisp[0] == "") { // multiplication mode, first manual word not defined
			var p; var phrCount = 0
			firstStep:
			for (i = 0; i < userDB.length; i++) { // for each phrase in database
				for (n = 1; n < encCiphValsArr.length; n++) {
					if (userDB[i][n] < encCiphValsArr[n]) {
						// just continue if first phrase is less that matched value
					} else {
						continue firstStep // start with a different word
					}
				}
				if (wordDisp[1] !== "") { // if second manual word is not empty
					for (n = 1; n < encCiphValsArr.length; n++) {
						if (cipherList[encCiphIndArr[n-1]].calcGematria(userDB[i][0] + wordDisp[1]) < encCiphValsArr[n]) {
							// just continue if phrase is less that matched value
						} else {
							continue firstStep // next word
						}
					}
				}
				secondStep:
				for (p = 0; p < userDB.length; p++) { // second phrase from database
					for (n = 1; n < encCiphValsArr.length; n++) {
						if (cipherList[encCiphIndArr[n-1]].calcGematria(userDB[i][0] + wordDisp[1] + userDB[p][0] + wordDisp[2]) == encCiphValsArr[n]) { // exact match
							// just continue if first phrase is less that matched value
						} else {
							continue secondStep // start with a different second phrase
						}
					}
					queryResult.push((wordDisp[0]+' '+userDB[i][0]+' '+wordDisp[1]+' '+userDB[p][0]+' '+wordDisp[2]).trim().replace(/ +/g, ' ')) // exact match, add phrase (phrase box, first phrase, second phrase)
					phrCount++
				}
			}
		} else if (!optGemSubstitutionMode && wordDisp[0] !== "") { // multiplication mode, first manual word defined
			var p; var phrCount = 0
			firstStepF:
			for (i = 0; i < encDB.length; i++) { // for each phrase in database
				for (n = 1; n < encCiphValsArr.length; n++) {
					if (cipherList[encCiphIndArr[n-1]].calcGematria(wordDisp[0] + encDB[i]) < encCiphValsArr[n]) {
						// just continue if first phrase is less that matched value
					} else {
						continue firstStepF // start with a different word
					}
				}
				secondStepF:
				for (p = 0; p < encDB.length; p++) { // second phrase from database
					for (n = 1; n < encCiphValsArr.length; n++) {
						if (cipherList[encCiphIndArr[n-1]].calcGematria(wordDisp[0] + encDB[i] + wordDisp[1] + encDB[p] + wordDisp[2]) == encCiphValsArr[n]) { // exact match
							// just continue if first phrase is less that matched value
						} else {
							continue secondStepF // start with a different second phrase
						}
					}
					queryResult.push((wordDisp[0]+' '+encDB[i]+' '+wordDisp[1]+' '+encDB[p]+' '+wordDisp[2]).trim().replace(/ +/g, ' ')) // exact match, add phrase (phrase box, first phrase, second phrase)
					phrCount++
				}
			}
		}

		var o = ''
		for (n = 0; n < encCiphIndArr.length; n++) {
			o += encCiphValsArr[n+1] + ' ' + cipherList[encCiphIndArr[n]].cipherName + '\n'
		}
		o += (optGemSubstitutionMode) ? '    ' + phrCount + ' results (Phrase Box: "' + word + '"; ' + calcEncMatchProb(phrCount, userDB.length) + ')' : '    ' + phrCount + ' results (Phrase Box: "' + word + '"; ' + calcEncMatchProb(phrCount, userDBlive.length, false) + ')'
		console.log(o)

		displayCalcNotification(phrCount+" results", 2500)

		queryResultInitial = [...queryResult] // save matches
		displayEncodingResults()
		return
	}
}

// =========================== Syllables ============================

var encAllSyl = []; var encConSyl = []; var encVowSyl = []; var alph = [];

function encodingInitSyllables() {

	alph = document.getElementById("encAlphabetBox").value.split(',')
	var vowels = document.getElementById("encVowelsBox").value.split(',')
	var cons = []; for (var i = 0; i < alph.length; i++) { if (vowels.indexOf(alph[i]) == -1) { cons.push(alph[i]) } }

	for (i = 0; i < encPrevExcLetStr.length; i++) {
		if (alph.indexOf(encPrevExcLetStr[i]) > -1) alph.splice(alph.indexOf(encPrevExcLetStr[i]),1)
		if (cons.indexOf(encPrevExcLetStr[i]) > -1) cons.splice(cons.indexOf(encPrevExcLetStr[i]),1)
		if (vowels.indexOf(encPrevExcLetStr[i]) > -1) vowels.splice(vowels.indexOf(encPrevExcLetStr[i]),1)
	}
	// console.log("vowels:"+vowels.length+" consonants:"+cons.length+" alphabet:"+alph.length)

	var syl = "" // syllable

	encVowSyl = [] // vowel syllables
	encConSyl = [] // consonant syllables
	var encStartVowSyl = [] // starts with vowel syllables

	for (var v = 0; v < vowels.length; v++) {
		for (a = 0; a < alph.length; a++) {
			//syl += vowels[v]+alph[a]+"\n"
			syl = vowels[v]+alph[a]
			if (encVowSyl.indexOf(syl) == -1) encVowSyl.push(syl) // push if not found
		}
		for (a = 0; a < alph.length; a++) {
			//syl += alph[a]+vowels[v]+"\n"
			syl = alph[a]+vowels[v]
			if (encVowSyl.indexOf(syl) == -1) encVowSyl.push(syl) // push if not found
		}
	}
	 
	// exclude "uu", "yy", total of 274
	if (encVowSyl.indexOf("uu") > -1) encVowSyl.splice(encVowSyl.indexOf("uu"),1)
	if (encVowSyl.indexOf("yy") > -1) encVowSyl.splice(encVowSyl.indexOf("yy"),1)

	//console.log(encVowSyl)

	for (var v = 0; v < vowels.length; v++) {
		for (a = 0; a < alph.length; a++) {
			//syl += vowels[v]+alph[a]+"\n"
			syl = vowels[v]+alph[a]
			if (encStartVowSyl.indexOf(syl) == -1) encStartVowSyl.push(syl) // push if not found
		}
	}
	// exclude "uu", "yy", total of 154
	if (encVowSyl.indexOf("uu") > -1) encStartVowSyl.splice(encVowSyl.indexOf("uu"),1)
	if (encVowSyl.indexOf("yy") > -1) encStartVowSyl.splice(encVowSyl.indexOf("yy"),1)

	//console.log(encStartVowSyl)
	//copy(JSON.stringify(encVowSyl).replace(/","/g, "\n"))

	for (var c = 0; c < cons.length; c++) {
		for (c2 = 0; c2 < cons.length; c2++) {
			syl = cons[c]+cons[c2]
			encConSyl.push(syl)
		}
	}
	// total of 400

	//copy(JSON.stringify(encConSyl).replace(/","/g, "\n"))

	encAllSyl = []
	for (i = 0; i < encVowSyl.length; i++) {
		encAllSyl.push(encVowSyl[i]) // add more weight
		encAllSyl.push(encVowSyl[i])
		encAllSyl.push(encVowSyl[i])
		encAllSyl.push(encVowSyl[i])
	}
	for (i = 0; i < encConSyl.length; i++) {
		encAllSyl.push(encConSyl[i])
	}
}

function encodingFindSylMatch(encCiphValsArr, encCiphIndArr, encSylLimitSteps = 1000000, encSylLenLimit = 50) {
	var i
	var word = sVal()+" " // value in phrase box
	if (encOddLength) {
		if (word.length == 1) word.trim() // trim spaces 
		word += alph[Math.floor(Math.random() * alph.length)] // random alphabet letter
	}
	var prev_syl = "" // previous syllable
	var first_syl = true
	var valid_match = true
	var n_count = 0 // iterations

	while (n_count < encSylLimitSteps) {
		prev_syl = word.substring(word.length-2,word.length) // previous syllable
					
		// first syllable
		if (first_syl) {
			word += encAllSyl[getRandomInt(encAllSyl.length)] // any syllable
			first_syl = false
		}
		// ends in 2 consonants, not first syllable
		else if (encConSyl.indexOf(prev_syl) > -1 && !first_syl) { // st -> stea, stem, stre
			word += encVowSyl[getRandomInt(encVowSyl.length)] // vowel syllable
		}
		// doesn't end in two consonants, not first syllable
		else if (encConSyl.indexOf(prev_syl) == -1 && !first_syl) { // sa -> sach, sami, said, sayo
			word += encAllSyl[getRandomInt(encAllSyl.length)] // any syllable
		}

		valid_match = true
		curGem = 0
		for (i = 0; i < encCiphValsArr.length; i++) {
			curGem = cipherList[encCiphIndArr[i]].calcGematria(word)
			if (curGem < encCiphValsArr[i] && word.length <= encSylLenLimit) { // simple calculation
				valid_match = false // continue building word
			} else if (curGem > encCiphValsArr[i] || word.length > encSylLenLimit) { // reset word
				valid_match = false
				var word = sVal()+" " // value in phrase box
				if (encOddLength) {
					if (word.length == 1) word.trim() // trim spaces 
					word += alph[Math.floor(Math.random() * alph.length)] // random alphabet letter
				}
				first_syl = true
				n_count++
				break
			}
		}
		if (valid_match) {
			n_count++
			console.log(word+" ("+n_count+' iterations)')
			return word
		}
	}
	displayCalcNotification('No matches were found after '+encSylLimitSteps.toLocaleString('en')+' steps!', 2500)
	
	return null
}