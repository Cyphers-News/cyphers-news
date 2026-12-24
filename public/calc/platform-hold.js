// Cyphers platform. Runs straight after jQuery, before any other calculator
// script. The scripts are appended to a page that has usually finished
// loading, so without this every $(document).ready handler would fire as
// soon as its own file ran - before the files after it had arrived - and
// reach for functions not yet defined. Released at the end of platform.js,
// once everything is in and initCalc has run, which is the order the original
// page had: deferred scripts, DOMContentLoaded, then the ready handlers.
jQuery.holdReady(true)
