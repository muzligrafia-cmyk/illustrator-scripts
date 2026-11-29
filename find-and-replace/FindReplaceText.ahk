#Requires AutoHotkey v2.0
#SingleInstance Force

; ------------------------------------------------------------------
;  FindReplaceText.ahk
;  Ctrl + Shift + F inside Illustrator opens the Find & Replace script.
;
;  Keep this file in the SAME folder as FindReplaceText.jsx.
;  (Or change the path on the next line to wherever the .jsx lives.)
; ------------------------------------------------------------------

FindReplaceScript := A_ScriptDir "\FindReplaceText.jsx"

; The hotkey only works while Illustrator is the active window,
; so Ctrl + Shift + F stays normal in every other program.
#HotIf WinActive("ahk_exe Illustrator.exe")
^+f::RunFindReplace()
#HotIf

RunFindReplace() {
    global FindReplaceScript

    if !FileExist(FindReplaceScript) {
        MsgBox("I can't find the script here:`n`n" FindReplaceScript
            . "`n`nPut FindReplaceText.jsx next to this .ahk file.",
            "Find & Replace", "Icon!")
        return
    }

    try {
        ai := ComObjActive("Illustrator.Application")
        ai.DoJavaScriptFile(FindReplaceScript)
    } catch as err {
        MsgBox("Illustrator wouldn't run the script.`n`n" err.Message,
            "Find & Replace", "Icon!")
    }
}
