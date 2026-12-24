// Boot the real calculator without account sync, handoffs, database download or history.
runOnceRestoreCalcSet = false
saveCalcSettingsLocalStorage = function () {}
welcomeShown = true
initCalc(true)
jQuery.holdReady(false)
jQuery(function () {
  var box = document.getElementById("phraseBox")
  box.value = "Cyphers"
  box.dispatchEvent(new Event("input"))
  document.getElementById("loader").style.display = "none"
})
