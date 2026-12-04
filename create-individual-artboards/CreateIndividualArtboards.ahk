; CreateIndividualArtboards.ahk  (AutoHotkey v2)
; ------------------------------------------------------------
; Shift + 0  -> opens the options panel with your last-used settings
;
; Keep this file in the same folder as CreateIndividualArtboards.jsx.
; Only active while Illustrator is the window in front.
; While typing live text, Shift + 0 still types § like normal.

#Requires AutoHotkey v2.0
#SingleInstance Force

global CIA_JSX := A_ScriptDir "\CreateIndividualArtboards.jsx"

#HotIf WinActive("ahk_exe Illustrator.exe")
$+0:: RunCIA()
#HotIf

RunCIA() {
    if !FileExist(CIA_JSX) {
        MsgBox "Can't find CreateIndividualArtboards.jsx next to this .ahk file.", "CreateIndividualArtboards"
        return
    }

    try ai := ComObjActive("Illustrator.Application")
    catch {
        try ai := ComObject("Illustrator.Application")
        catch {
            MsgBox "Couldn't connect to Illustrator.", "CreateIndividualArtboards"
            return
        }
    }

    ; Forward slashes + escaped apostrophes so the path is safe inside JavaScript
    jsxPath := StrReplace(StrReplace(CIA_JSX, "\", "/"), "'", "\'")

    code := "var CIA_RESULT=''; $.evalFile(new File('" jsxPath "')); CIA_RESULT;"

    try result := ai.DoJavaScript(code)
    catch as err {
        MsgBox "Illustrator didn't run the script:`n" err.Message, "CreateIndividualArtboards"
        return
    }

    ; You were typing text -> type the § that Shift + 0 normally gives
    if (result = "TEXT")
        Send "{U+00A7}"
}
