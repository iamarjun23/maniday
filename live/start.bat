@echo off
rem Starts the Manidhay site at http://localhost:5186 and opens it.
rem Keep the same address: admin edits are saved per address in this browser.
cd /d "%~dp0"
start "Manidhay site - close this window to stop" py -m http.server 5186
timeout /t 2 >nul
start "" http://localhost:5186/
