import { BOOKMARK_PATH } from "../bookmark-path";

/**
 * The calculator's page, as the original index.html lays it out, without
 * its scripts (CalcBoot loads those) and without the empty logo slot (the
 * logo is the Cyphers tab now). Rendered as raw HTML so React never
 * touches what the calculator draws into it.
 */
export const CALC_BODY = String.raw`
<div id="loader"></div>
<canvas id="canv" aria-hidden="true"></canvas>

<!-- Fixed so it survives whichever menu is rebuilding #calcOptionsPanel, and
     stays reachable even once focus mode has hidden that whole row. -->
<button id="focusModeBtn" class="focusModeBtn" type="button" title="Focus mode: hide the menu and phrase box for a clean screenshot (tap again to restore)" aria-label="Toggle focus mode" aria-pressed="false" onclick="toggleFocusMode()">
	<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
		<path d="M9 4H4v5"></path>
		<path d="M15 4h5v5"></path>
		<path d="M20 15v5h-5"></path>
		<path d="M9 20H4v-5"></path>
	</svg>
</button>

<!-- Cyphers platform: the share icon opens a short menu (platformShareMenu in
     calc.js): Save as GIF, Save as Video, then Share a Card, what a click here
     did on the original. The Export menu is a tab in the row. -->
<button id="shareResultBtn" class="shareResultBtn" type="button" title="Share: GIF, video or a card" aria-label="Share: GIF, video or a card" aria-haspopup="true" aria-controls="shareCornerPanel" aria-expanded="false" onclick="cornerMenuToggle('share', event)">
	<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
		<path d="M12 15V3"></path>
		<path d="M7.5 7.5L12 3l4.5 4.5"></path>
		<path d="M4 13v6a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6"></path>
	</svg>
</button>

<!-- History selection launcher, beside the sliders icon. updateHistoryTable()
     draws the button in here (empty while there is no history), so it is never
     part of the results table people screenshot. -->
<span id="histSelectCorner" class="histSelectCorner"></span>

<!-- Mirrors #focusModeBtn on the opposite corner - opens a small panel of
     display ticks, or in Focus Mode the picks for what that mode shows
     (calc.js renames it as the mode flips). -->
<button id="focusOptionsBtn" class="focusOptionsBtn" type="button" title="Display options" aria-label="Display options" onclick="toggleFocusOptionsPanel()">
	<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
		<line x1="4" y1="21" x2="4" y2="14"></line>
		<line x1="4" y1="10" x2="4" y2="3"></line>
		<line x1="12" y1="21" x2="12" y2="12"></line>
		<line x1="12" y1="8" x2="12" y2="3"></line>
		<line x1="20" y1="21" x2="20" y2="16"></line>
		<line x1="20" y1="12" x2="20" y2="3"></line>
		<line x1="1" y1="14" x2="7" y2="14"></line>
		<line x1="9" y1="8" x2="15" y2="8"></line>
		<line x1="17" y1="16" x2="23" y2="16"></line>
	</svg>
</button>

<!-- preload font -->
<span style="font-family: 'Roboto Mono';"></span>

<div id="calcMain">

	<center>

		<div id="calcOptionsPanel"></div>

		<div id="colorControlsMenuArea"></div>
		<div id="editCiphersMenuArea"></div>
		<div id="dateCalcMenuArea"></div>
		<div id="astroMenuArea"></div>
		<div id="profileMenuArea"></div>
		<div id="masterDecoderMenuArea"></div>

		<div id="inputArea">
		  <input id="queryDBbtn" class="hideValue" type="button" onclick="recordDexNumber(sVal());queryDatabase()" value="Query">
		  <input id="phraseBox" aria-label="Phrase or number to decode" autofocus type="text" spellcheck="false" autocomplete="off" oninput="updateEnabledCipherTable(); updateWordBreakdown(breakCipher,false,false);" onkeydown="if(event.keyCode===13&&!event.repeat)recordDexNumber(this.value);phraseBoxKeypress(event.keyCode)" ondrop="dropHandler(event)" ondragover="dragOverHandler(event)">
		  <!-- a <button> rather than an <input>, so the return arrow can be drawn:
		       Montserrat has no glyph for U+23CE or U+21B5, so a text one fell back
		       to whatever the system had and came out thin and undersized -->
		  <button id="enterPhraseBtn" type="button" title="Add this phrase to the table (Enter)" aria-label="Add phrase" onclick="recordDexNumber(sVal());phraseBoxKeypress(13);document.getElementById('phraseBox').focus()"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 10 5 14 9 18"></polyline><path d="M20 6v4a4 4 0 0 1-4 4H5"></path></svg></button>
		  <button hidden type="button" id="logDraftBtn" title="Review this phrase in Saved before publishing to the Log" aria-label="Review phrase before publishing to the Log"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="${BOOKMARK_PATH}"/></svg></button>
		  <input id="highlightBox" aria-label="Filter and highlight the history table" type="text" spellcheck="false" autocomplete="off"><span id="clearFilterButton"></span>
		</div>

		<div id="enabledCiphTable"></div>

		<div id="BreakdownDetails">
			<div id="BreakdownSpot"></div>
			<div id="ChartSpotScroll"><div id="ChartSpot"></div></div>
		</div>
	</center>


	<center>	
		<div id="HistoryTableArea"></div>
	</center>
</div>

<span id="loadPanel"></span>
`;
