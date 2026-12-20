@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1 || goto :missing
where npm >nul 2>&1 || goto :missing
if not exist "node_modules\ws\index.js" (
  call npm ci
  if errorlevel 1 goto :failed
)
set PORT=3000
echo Open http://localhost:3000 after the server starts.
echo Press Ctrl+C here to stop the server.
call npm start
if errorlevel 1 goto :failed
exit /b 0
:missing
echo Install Node.js with npm first, or use the separate offline HTML.
pause
exit /b 1
:failed
echo Could not start Ranchi. Check the message above.
pause
exit /b 1
