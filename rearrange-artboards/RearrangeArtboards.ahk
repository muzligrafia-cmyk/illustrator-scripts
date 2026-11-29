#Requires AutoHotkey v2.0
#SingleInstance Force

; Alt+Shift+R in Illustrator -> runs RearrangeArtboards.jsx
; Keep RearrangeArtboards.jsx in the SAME folder as this file
; (or change the path below).
;
; v2: talks to Illustrator directly (COM) instead of "opening" the .jsx,
; so Illustrator no longer shows the "You're about to run the script..." warning.
ScriptPath := A_ScriptDir "\RearrangeArtboards.jsx"

#HotIf WinActive("ahk_exe Illustrator.exe")
!+r:: {
    if !FileExist(ScriptPath) {
        MsgBox "Can't find RearrangeArtboards.jsx here:`n" ScriptPath
        return
    }
    ai := ""
    try {
        ai := ComObjActive("Illustrator.Application")
    } catch {
        try {
            ai := ComObject("Illustrator.Application")
        } catch {
            MsgBox "Couldn't connect to Illustrator."
            return
        }
    }
    try {
        ai.DoJavaScriptFile(ScriptPath)
    } catch as err {
        MsgBox "Illustrator couldn't run the script:`n" err.Message
    }
}
#HotIf
