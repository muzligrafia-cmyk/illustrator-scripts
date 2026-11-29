#Requires AutoHotkey v2.0
#SingleInstance Force

; DeleteOffArtboard.ahk
; Shift+Delete in Illustrator runs DeleteOffArtboard.jsx.
; Keep this file in the SAME folder as DeleteOffArtboard.jsx.
; (Shift+Delete only does this while Illustrator is the active window.)

#HotIf WinActive("ahk_exe Illustrator.exe")

+Delete:: {
    try {
        ai := ComObject("Illustrator.Application")
        ai.DoJavaScriptFile(A_ScriptDir "\DeleteOffArtboard.jsx")
    } catch as e {
        MsgBox("Couldn't run DeleteOffArtboard.jsx:`n`n" e.Message)
    }
}

#HotIf
