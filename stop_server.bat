@echo off
setlocal EnableExtensions
title OX-DIGITAL Local Development Stopper

rem ============================================================================
rem Phase 1.8 / 1.10 Safety Hardening:
rem - NEVER invokes docker-compose.production.yml or .env.production
rem - NEVER executes broad docker compose down / prune / port-based kills
rem - NEVER terminates unrelated cmd.exe, Windows Terminal, or elevated admin shells
rem - Verifies exact process image (cmd.exe) AND command line containing this exact
rem   workspace directory before stopping a local dev process; refuses if uncertain.
rem - Targets ONLY explicitly verified local OX-DIGITAL verification containers
rem   (ox-digital-verify-postgres, ox-digital-verify-redis) using --type container.
rem - Preserves all volumes, data, and unrelated containers (e.g. ox-digital-nginx).
rem ============================================================================

set "SCRIPT_DIR=%~dp0"
if "%SCRIPT_DIR:~-1%"=="\" set "SCRIPT_DIR=%SCRIPT_DIR:~0,-1%"
cd /d "%SCRIPT_DIR%"

set "PG_CONTAINER=ox-digital-verify-postgres"
set "REDIS_CONTAINER=ox-digital-verify-redis"

echo ============================================================================
echo   Stopping OX-DIGITAL Education LOCAL Development Environment
echo   Workspace: %SCRIPT_DIR%
echo ============================================================================
echo.

echo [1/2] Stopping verified local OX-DIGITAL dev windows (cmd.exe + workspace + service path match)...
powershell -NoProfile -Command "$ws = [Regex]::Escape($env:SCRIPT_DIR); $procs = Get-CimInstance Win32_Process -Filter \"Name='cmd.exe'\" -ErrorAction SilentlyContinue; $stopped = 0; foreach ($p in $procs) { $cmd = [string]$p.CommandLine; if (-not $cmd) { continue }; if ($cmd -notmatch $ws) { continue }; if ($cmd -notmatch '(services\\\\(auth|user|ai|course|analytics)-service|apps\\\\frontend)') { continue }; $gp = Get-Process -Id $p.ProcessId -ErrorAction SilentlyContinue; if ($gp -and $gp.MainWindowTitle -like 'Administrator:*') { Write-Output ('  - Skipping elevated Administrator window PID=' + $p.ProcessId); continue }; Write-Output ('  - Stopping verified local dev PID=' + $p.ProcessId); taskkill /PID $p.ProcessId /FI 'IMAGENAME eq cmd.exe' /T /F | Out-Null; $stopped++ }; if ($stopped -eq 0) { Write-Output '  - No verified local OX-DIGITAL dev cmd.exe windows found (or running under an unmanaged terminal; stop manually if needed).' }"

echo.
echo [2/2] Stopping dedicated local verification containers (volumes preserved)...
where docker >nul 2>&1
if errorlevel 1 (
    echo [INFO] Docker CLI not found in PATH; skipping container stop.
    goto :DONE
)

call :STOP_VERIFIED_CONTAINER "%PG_CONTAINER%"
call :STOP_VERIFIED_CONTAINER "%REDIS_CONTAINER%"

:DONE
echo.
echo ============================================================================
echo   Local OX-DIGITAL development resources stopped safely.
echo   Production services, unrelated containers, and all volumes were untouched.
echo ============================================================================
echo.
exit /b 0

:STOP_VERIFIED_CONTAINER
set "TARGET_NAME=%~1"
set "ACTUAL_NAME="
for /f "usebackq delims=" %%N in (`docker inspect --type container --format "{{.Name}}" "%TARGET_NAME%" 2^>nul`) do set "ACTUAL_NAME=%%N"
if /I not "%ACTUAL_NAME%"=="/%TARGET_NAME%" (
    echo   - Container "%TARGET_NAME%" not present or identity not verified; skipping.
    exit /b 0
)
set "IS_RUNNING="
for /f "usebackq delims=" %%S in (`docker inspect --type container --format "{{.State.Running}}" "%TARGET_NAME%" 2^>nul`) do set "IS_RUNNING=%%S"
if /I "%IS_RUNNING%"=="true" (
    echo   - Stopping verified local container: %TARGET_NAME%
    docker stop "%TARGET_NAME%" >nul
    if errorlevel 1 (
        echo   - [WARN] Failed to stop container "%TARGET_NAME%".
    )
) else (
    echo   - Verified local container already stopped: %TARGET_NAME%
)
exit /b 0
