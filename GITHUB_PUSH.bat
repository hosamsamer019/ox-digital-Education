@echo off
setlocal enabledelayedexpansion
title OX-DIGITAL Education - One-Click Safe GitHub Push

:: ============================================================================
:: 1. Working Directory Resolution & Optional Flags
:: ============================================================================
cd /d "%~dp0"

set "AUTO_MSG=0"
set "DO_PAUSE=1"
set "COMMIT_MSG="

for %%A in (%*) do (
    if /i "%%~A"=="--auto" (
        set "AUTO_MSG=1"
    ) else if /i "%%~A"=="--no-pause" (
        set "DO_PAUSE=0"
    ) else (
        if not defined COMMIT_MSG set "COMMIT_MSG=%%~A"
    )
)

echo ================================================================================
echo           OX-DIGITAL EDUCATION - SAFE ONE-CLICK GITHUB PUSH
echo ================================================================================
echo.

:: ============================================================================
:: 2. Verify Git Installation & Repository
:: ============================================================================
echo [1/8] Verifying Git installation and repository...
where git >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Git was not found in PATH. Please install Git for Windows.
    goto :fail
)

git rev-parse --is-inside-work-tree >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Current directory is not a Git repository.
    goto :fail
)

set "EXPECTED_NAME=Hosam Samer"
set "EXPECTED_EMAIL=147071424+hosamsamer019@users.noreply.github.com"
set "GIT_USER_NAME="
set "GIT_USER_EMAIL="
for /f "tokens=*" %%N in ('git config user.name 2^>nul') do set "GIT_USER_NAME=%%N"
for /f "tokens=*" %%E in ('git config user.email 2^>nul') do set "GIT_USER_EMAIL=%%E"
if /i not "!GIT_USER_NAME!"=="%EXPECTED_NAME%" (
    git config --local user.name "%EXPECTED_NAME%"
    set "GIT_USER_NAME=%EXPECTED_NAME%"
)
if /i not "!GIT_USER_EMAIL!"=="%EXPECTED_EMAIL%" (
    git config --local user.email "%EXPECTED_EMAIL%"
    set "GIT_USER_EMAIL=%EXPECTED_EMAIL%"
)
echo    [OK] Git repository and GitHub author confirmed ^(!GIT_USER_NAME! ^<!GIT_USER_EMAIL!^>^).

:: ============================================================================
:: 3. Verify Authorized Remote URL
:: ============================================================================
echo [2/8] Verifying authorized GitHub remote...
set "EXPECTED_REMOTE=https://github.com/hosamsamer019/ox-digital-Education.git"
set "ACTUAL_REMOTE="
for /f "tokens=*" %%R in ('git config --get remote.origin.url 2^>nul') do set "ACTUAL_REMOTE=%%R"

if "!ACTUAL_REMOTE!"=="" (
    echo [ERROR] No 'origin' remote is configured.
    goto :fail
)

if /i not "!ACTUAL_REMOTE!"=="%EXPECTED_REMOTE%" (
    echo [ERROR] Remote URL mismatch!
    echo   Expected: %EXPECTED_REMOTE%
    echo   Actual:   !ACTUAL_REMOTE!
    echo Push aborted for safety.
    goto :fail
)
echo    [OK] Authorized remote confirmed: !ACTUAL_REMOTE!

:: ============================================================================
:: 4. Verify Active Branch is 'main'
:: ============================================================================
echo [3/8] Verifying active branch...
set "CURRENT_BRANCH="
for /f "tokens=*" %%B in ('git rev-parse --abbrev-ref HEAD 2^>nul') do set "CURRENT_BRANCH=%%B"

if /i not "!CURRENT_BRANCH!"=="main" (
    echo [ERROR] Active branch is '!CURRENT_BRANCH!'. Expected branch is 'main'.
    echo Please switch to main branch before publishing: git checkout main
    goto :fail
)
echo    [OK] Active branch is 'main'.

:: ============================================================================
:: 5. Check Remote Status & Divergence
:: ============================================================================
echo [4/8] Fetching latest remote state from origin...
git fetch origin main >nul 2>&1
if errorlevel 1 (
    echo    [INFO] Could not fetch origin/main ^(remote may be empty or offline^).
)

set "AHEAD=0"
set "BEHIND=0"
git rev-parse --verify origin/main >nul 2>&1
if not errorlevel 1 (
    for /f "tokens=1,2" %%A in ('git rev-list --left-right --count HEAD...origin/main 2^>nul') do (
        set "AHEAD=%%A"
        set "BEHIND=%%B"
    )
    if !BEHIND! gtr 0 (
        echo.
        echo [WARNING] Your local branch is behind origin/main by !BEHIND! commit^(s^).
        echo Please run GITHUB_PULL.bat first to safely retrieve upstream updates!
        echo Push cancelled to prevent overwriting remote work.
        goto :fail
    )
)

:: ============================================================================
:: 6. Check for Local Changes
:: ============================================================================
echo [5/8] Inspecting local working tree...
set "HAS_LOCAL_CHANGES="
for /f "tokens=*" %%S in ('git status --porcelain 2^>nul') do (
    set "HAS_LOCAL_CHANGES=1"
    goto :has_changes
)

:has_changes
if not defined HAS_LOCAL_CHANGES (
    if !AHEAD! gtr 0 (
        echo    [INFO] Working tree is clean, and you have !AHEAD! unpushed commit^(s^).
        goto :do_push
    )
    git rev-parse --verify origin/main >nul 2>&1
    if errorlevel 1 (
        git rev-parse --verify HEAD >nul 2>&1
        if not errorlevel 1 (
            echo    [INFO] Initial commit ready to be published to empty remote.
            goto :do_push
        )
    )
    echo.
    echo ================================================================================
    echo [OK] The repository is already up to date. No changes to commit or push.
    echo ================================================================================
    goto :success
)

echo.
echo Pending changes to be committed:
echo --------------------------------------------------------------------------------
git status --short
echo --------------------------------------------------------------------------------
echo.

:: Optional commit message: press Enter for automatic timestamped message
if not defined COMMIT_MSG (
    if "%AUTO_MSG%"=="0" (
        set /p "COMMIT_MSG=Enter commit message (or press Enter for automatic message): "
    )
)

if "!COMMIT_MSG!"=="" (
    for /f "delims=" %%T in ('powershell.exe -NoProfile -Command "Get-Date -Format 'yyyy-MM-dd HH:mm'"') do set "NOW_TS=%%T"
    set "COMMIT_MSG=chore: sync local updates (!NOW_TS!)"
    echo    [INFO] Using automatic commit message: !COMMIT_MSG!
)

:: Stage all valid changes (respecting .gitignore)
git add -A
if errorlevel 1 (
    echo [ERROR] Failed to stage files with git add -A.
    goto :fail
)

echo.
echo [6/8] Staged changes summary:
git --no-pager diff --cached --shortstat

:: ============================================================================
:: 7. Staged-File Security & Size Gate
:: ============================================================================
echo.
echo [7/8] Running security gate on staged files...
powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "$staged = git diff --cached --name-only; $bad = $staged | Where-Object { ($_ -match '(?i)(^|/)\.env($|\..*)' -and $_ -notmatch '(?i)\.example$') -or $_ -match '(?i)\.(dump|pem|key|pfx|p12|bak)$' -or $_ -match '(?i)(^|/)(backups|scratch|secrets)/' -or $_ -match '(?i)(^|/)(credentials|secret|token)\.json$' }; if ($bad) { Write-Host '[SECURITY ERROR] Prohibited sensitive files detected in staged index:' -ForegroundColor Red; $bad | ForEach-Object { Write-Host \"  - $_\" -ForegroundColor Red }; exit 1 }; $large = $staged | Where-Object { (Test-Path $_) -and ((Get-Item $_).Length -gt 52428800) }; if ($large) { Write-Host '[SIZE ERROR] Files larger than 50 MB detected (GitHub limit risk):' -ForegroundColor Red; $large | ForEach-Object { Write-Host \"  - $_\" -ForegroundColor Red }; exit 1 }; exit 0"

if errorlevel 1 (
    echo.
    echo ================================================================================
    echo [SECURITY/SIZE GATE FAILED] Sensitive or oversized files were detected!
    echo Unstaging all files immediately for safety.
    echo ================================================================================
    git reset >nul 2>&1
    goto :fail
)
echo    [PASS] Security gate passed. No secrets or oversized artifacts staged.

:: Commit changes
git commit -m "!COMMIT_MSG!"
if errorlevel 1 (
    echo [ERROR] Git commit failed. Check git user.name / user.email configuration.
    goto :fail
)

:: ============================================================================
:: 8. Push to GitHub
:: ============================================================================
:do_push
echo.
echo [8/8] Publishing to GitHub (origin main)...
git push -u origin main
if errorlevel 1 (
    echo.
    echo ================================================================================
    echo [ERROR] Git push failed.
    echo Possible causes:
    echo  - Network connectivity error
    echo  - GitHub authentication required ^(Git Credential Manager^)
    echo  - Remote contains new commits; run GITHUB_PULL.bat first
    echo ================================================================================
    goto :fail
)

:success
echo.
echo ================================================================================
echo [SUCCESS] Local changes successfully synchronized to GitHub!
echo Remote: %EXPECTED_REMOTE% ^(branch: main^)
echo ================================================================================
echo.
if "%DO_PAUSE%"=="1" pause
exit /b 0

:fail
echo.
echo ================================================================================
echo [ABORTED] Push operation was not completed. No remote changes were made.
echo ================================================================================
echo.
if "%DO_PAUSE%"=="1" pause
exit /b 1
