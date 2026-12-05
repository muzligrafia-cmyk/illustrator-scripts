; ==============================================================
;  Illustrator hotkeys - Show Dimensions (ShowDimensions.jsx)
; --------------------------------------------------------------
;  Ctrl+Shift+M       Label the selection with the saved options
;  Ctrl+Alt+Shift+M   Open the options window first
;
;  Needs AutoHotkey v2  (https://www.autohotkey.com)
;  Keep this file in the SAME folder as ShowDimensions.jsx.
;  The hotkeys only exist while Illustrator is the active window.
;
;  Heads-up: Ctrl+Shift+M is normally Illustrator's
;  Object > Transform > Move... While this file runs, it labels
;  dimensions instead. (Move still opens with Enter on a
;  selected object, or from the menu.)
;
;  Want different keys? Edit the lines under #HotIf below.
;  ^ = Ctrl   + = Shift   ! = Alt   # = Win
; ==============================================================

#Requires AutoHotkey v2.0
#SingleInstance Force

#HotIf WinActive("ahk_exe Illustrator.exe")
^+m::RunJsx("ShowDimensions.jsx", "SHOWDIM_MODE", "run")
^!+m::RunJsx("ShowDimensions.jsx", "SHOWDIM_MODE", "options")
#HotIf

; Sets a variable, then runs a script that sits next to this file inside Illustrator.
RunJsx(fileName, varName, value) {
    static busy := false
    if busy                      ; ignore a second press while the first is still running
        return
    busy := true
    try {
        jsx := A_ScriptDir "\" fileName
        if !FileExist(jsx) {
            MsgBox("Can't find " fileName " next to this file.`n`nLooked here:`n" jsx, "Show Dimensions", "Icon!")
            return
        }

        ; Get hold of the running Illustrator
        ai := ""
        try ai := ComObjActive("Illustrator.Application")
        catch {
            try ai := ComObject("Illustrator.Application")
            catch as e {
                MsgBox("Couldn't reach Illustrator.`n`n" e.Message, "Show Dimensions", "Icon!")
                return
            }
        }

        ; Set the variable, then run the script (ExtendScript wants forward slashes)
        scriptPath := StrReplace(StrReplace(jsx, "\", "/"), "'", "\'")
        code := varName " = '" value "'; $.evalFile(new File('" scriptPath "'));"
        try ai.DoJavaScript(code)
        catch as e
            MsgBox("Illustrator reported a problem:`n`n" e.Message, "Show Dimensions", "Icon!")
    } finally {
        busy := false
    }
}
