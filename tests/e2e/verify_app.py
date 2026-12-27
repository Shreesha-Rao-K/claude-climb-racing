import argparse
import json
import os
import subprocess
import sys
import time
import urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

PROJECT_DIR = Path(__file__).resolve().parents[2]
DEFAULT_OUT_DIR = Path(
    r"C:\Users\ASUS\.gemini\antigravity\brain\53716241-328a-4dfc-acc4-d6b741f7ab7d\screenshots"
)
PORT = 4173
BASE_URL = f"http://127.0.0.1:{PORT}/"


def start_preview_server(port: int) -> subprocess.Popen:
    vite_bin = PROJECT_DIR / "node_modules" / "vite" / "bin" / "vite.js"
    if vite_bin.exists():
        cmd = ["node", str(vite_bin), "preview", "--host", "127.0.0.1", "--port", str(port), "--strictPort"]
    elif os.name == "nt":
        cmd = ["cmd", "/c", "npx", "vite", "preview", "--host", "127.0.0.1", "--port", str(port), "--strictPort"]
    else:
        cmd = ["npx", "vite", "preview", "--host", "127.0.0.1", "--port", str(port), "--strictPort"]
    return subprocess.Popen(
        cmd,
        cwd=str(PROJECT_DIR),
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )


def stop_process_tree(proc: subprocess.Popen) -> None:
    if proc.poll() is not None:
        return
    if os.name == "nt":
        subprocess.run(
            ["taskkill", "/F", "/T", "/PID", str(proc.pid)],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            check=False,
        )
    else:
        proc.terminate()
    try:
        proc.wait(timeout=5)
    except Exception:
        proc.kill()


def wait_for_server(url: str, timeout: float = 20.0) -> None:
    deadline = time.time() + timeout
    last_err = None
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=2) as resp:
                if resp.status == 200:
                    return
        except Exception as exc:
            last_err = exc
            time.sleep(0.25)
    raise RuntimeError(f"Preview server did not start at {url}: {last_err}")


def launch_browser(p):
    for kwargs in (
        {"headless": True, "channel": "chrome"},
        {"headless": True, "channel": "msedge"},
        {"headless": True},
    ):
        try:
            return p.chromium.launch(**kwargs)
        except Exception:
            continue
    raise RuntimeError("No Chromium/Chrome/Edge browser executable available for Playwright.")


def dismiss_splash_if_present(page) -> None:
    btn = page.locator('[data-testid="splash-play-btn"]')
    if btn.count() > 0 and btn.first.is_visible():
        btn.first.click(timeout=3000)
        page.wait_for_timeout(450)


def check_no_overflow(page, label: str) -> None:
    overflow = page.evaluate(
        "() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth })"
    )
    assert overflow["sw"] <= overflow["iw"], f"Horizontal overflow on {label}: {overflow}"


def run_prod_smoke(browser) -> dict:
    """Verify clean production dist/ hides window.__HCR_DEBUG__ completely."""
    context = browser.new_context(viewport={"width": 1280, "height": 720})
    page = context.new_page()
    errors: list[str] = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.goto(BASE_URL, wait_until="networkidle")
    page.wait_for_timeout(400)
    has_debug = page.evaluate("() => typeof window.__HCR_DEBUG__ !== 'undefined'")
    assert has_debug is False, "Production dist/ unexpectedly exposed window.__HCR_DEBUG__!"
    title = page.title()
    assert title == "Claude Climb Racing", f"Unexpected prod title: {title}"
    assert errors == [], f"Prod pageerrors: {errors}"
    context.close()
    return {"prod_debug_hidden": True}


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--out-dir", default=str(DEFAULT_OUT_DIR))
    parser.add_argument("--port", type=int, default=PORT)
    parser.add_argument(
        "--mode",
        choices=("full", "prod-only"),
        default="full",
        help="full expects VITE_ENABLE_DEBUG=1 build; prod-only checks clean prod bundle hides debug hook.",
    )
    args = parser.parse_args()

    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    base_url = f"http://127.0.0.1:{args.port}/"
    global BASE_URL
    BASE_URL = base_url

    server = start_preview_server(args.port)
    console_errors: list[str] = []
    page_errors: list[str] = []
    failed_requests: list[str] = []
    results: dict[str, object] = {}

    try:
        wait_for_server(base_url, 25.0)
        with sync_playwright() as p:
            browser = launch_browser(p)

            if args.mode == "prod-only":
                results.update(run_prod_smoke(browser))
                browser.close()
                print(json.dumps(results, indent=2))
                return 0

            context = browser.new_context(viewport={"width": 1280, "height": 720})
            page = context.new_page()

            # Read-only spy to observe HTMLAudioElement playback state after user gesture
            page.add_init_script(
                """
                const __OrigAudio = window.Audio;
                window.__HCR_AUDIOS__ = [];
                window.Audio = function(...args) {
                  const el = new __OrigAudio(...args);
                  window.__HCR_AUDIOS__.push(el);
                  return el;
                };
                window.Audio.prototype = __OrigAudio.prototype;
                """
            )

            # Intercept /api/log-visit in static vite preview (no backend mounted on preview) cleanly with 204
            def route_api(route):
                if "/api/log-visit" in route.request.url:
                    route.fulfill(status=204, body="")
                else:
                    route.continue_()

            page.route("**/api/log-visit*", route_api)

            page.on(
                "console",
                lambda msg: console_errors.append(msg.text)
                if msg.type == "error"
                else None,
            )
            page.on("pageerror", lambda err: page_errors.append(str(err)))
            page.on(
                "response",
                lambda resp: failed_requests.append(f"{resp.status} {resp.url}")
                if resp.status >= 400
                else None,
            )

            # Verify audio files directly return 200 and non-zero bytes
            audio_checks = {}
            for name in ("menu-theme.mp3", "main-theme.mp3"):
                resp = page.request.get(f"{base_url}audio/{name}")
                body = resp.body()
                audio_checks[name] = {"status": resp.status, "bytes": len(body)}
                assert resp.status == 200, f"Audio {name} HTTP {resp.status}"
                assert len(body) > 100000, f"Audio {name} unexpectedly small: {len(body)}"
            results["audio"] = audio_checks

            # 1. Load app -> Splash MUST stay active >2s, and Tab must NOT dismiss splash!
            page.goto(base_url, wait_until="networkidle")
            page.wait_for_timeout(2300)
            page.keyboard.press("Tab")
            page.wait_for_timeout(200)
            title = page.title()
            assert title == "Claude Climb Racing", f"Unexpected document.title: {title}"
            aria_label = page.locator("#game-canvas").get_attribute("aria-label")
            assert aria_label == "Claude Climb Racing game canvas", f"Unexpected aria-label: {aria_label}"
            splash_text = page.locator(".hcr-splash-logo").inner_text().upper()
            assert "CLAUDE CLIMB" in splash_text and "RACING" in splash_text and "HILL CLIMB" not in splash_text
            state0 = page.evaluate("() => window.__HCR_DEBUG__.getState()")
            assert state0["splashActive"] is True, "Splash dismissed without explicit PLAY click!"
            assert state0["audioUnlocked"] is False, "Audio unlocked before user gesture!"
            assert "playerId" not in state0, "Debug hook must omit playerId!"
            assert state0["totalCoins"] == 0 and state0["totalGems"] == 50 and state0["paintTokens"] == 2
            page.screenshot(path=str(out_dir / "01_splash.png"))
            results["splash_tab_safe_and_active_2_5s"] = True

            # Click PLAY -> audio unlocks & menu-theme.mp3 fades in
            page.click('[data-testid="splash-play-btn"]')
            page.wait_for_timeout(750)
            post_splash = page.evaluate("() => window.__HCR_DEBUG__.getState()")
            assert post_splash["splashActive"] is False
            assert post_splash["audioUnlocked"] is True
            audio_state = page.evaluate(
                """() => (window.__HCR_AUDIOS__ || []).map(a => ({
                  src: a.currentSrc || a.src,
                  paused: a.paused,
                  volume: Number(a.volume.toFixed(3)),
                  currentTime: Number(a.currentTime.toFixed(3))
                }))"""
            )
            menu_track = next((a for a in audio_state if "menu-theme.mp3" in a["src"]), None)
            assert menu_track and not menu_track["paused"] and menu_track["volume"] > 0.2, audio_state
            results["menu_audio_playback"] = menu_track
            page.screenshot(path=str(out_dir / "02_menu_vehicle.png"))

            # 2. STAGE carousel: Countryside & Seasons (4-biome leaves/snow preview!)
            page.click('.js-tab[data-tab="stage"]')
            page.wait_for_timeout(250)
            page.screenshot(path=str(out_dir / "03_menu_stage_countryside.png"))
            page.click('.hcr-carousel-arrow.next[aria-label="Next stage"]')
            page.wait_for_timeout(250)
            page.screenshot(path=str(out_dir / "04_menu_stage_seasons.png"))

            # 3. SHOP tab -> claim free Daily Supply Crate & verify exact deltas (+5000/+20/+1)
            page.click('.js-tab[data-tab="shop"]')
            page.wait_for_timeout(250)
            page.screenshot(path=str(out_dir / "07_menu_shop.png"))
            crate_btn = page.locator(".hcr-shop-card .js-redeem").first
            assert crate_btn.is_enabled(), "Daily Supply Crate should be claimable on fresh save!"
            crate_btn.click()
            page.wait_for_timeout(250)
            after_crate = page.evaluate("() => window.__HCR_DEBUG__.getState()")
            assert after_crate["totalCoins"] == 5000, after_crate
            assert after_crate["totalGems"] == 70, after_crate
            assert after_crate["paintTokens"] == 3, after_crate
            results["after_crate"] = {"coins": 5000, "gems": 70, "paint": 3}

            # 4. TUNE tab -> real ENGINE purchase (500 coins) & verify level 2/13!
            page.click('.js-tab[data-tab="tune"]')
            page.wait_for_timeout(250)
            page.click('.hcr-tune-card[aria-label^="ENGINE"]')
            page.wait_for_timeout(250)
            page.screenshot(path=str(out_dir / "06_upgrade_popup.png"))
            page.click('.hcr-modal-panel .js-buy')
            page.wait_for_timeout(250)
            after_upg = page.evaluate("() => window.__HCR_DEBUG__.getState()")
            assert after_upg["vehicleUpgrades"]["hill_climber"][0] == 2, after_upg
            assert after_upg["totalCoins"] == 4500, after_upg
            page.screenshot(path=str(out_dir / "05_menu_tune.png"))
            if page.locator('.hcr-modal-panel .js-close').count() > 0:
                page.click('.hcr-modal-panel .js-close')
                page.wait_for_timeout(150)
            results["tune_upgrade_ok"] = True

            # 5. BUY BOOSTER? -> buy 1x Nitro Booster (30 gems)
            page.click(".js-btn-boosters")
            page.wait_for_timeout(250)
            page.screenshot(path=str(out_dir / "08_booster_popup.png"))
            page.click('.hcr-modal-panel .js-buy')
            page.wait_for_timeout(250)
            after_nitro = page.evaluate("() => window.__HCR_DEBUG__.getState()")
            assert after_nitro["boosters"]["nitro"] == 1
            assert after_nitro["totalGems"] == 40
            page.click('.hcr-modal-close.js-close')
            page.wait_for_timeout(150)

            # 6. DAILY MISSIONS, ACHIEVEMENTS, CUSTOMIZE (all 4 tabs + BACK revert!), SETTINGS (+ About + duplicate About guard!)
            page.click(".js-btn-missions")
            page.wait_for_timeout(250)
            page.screenshot(path=str(out_dir / "09_daily_missions.png"))
            page.keyboard.press("Escape")
            page.wait_for_timeout(150)

            page.click(".js-btn-achievements")
            page.wait_for_timeout(250)
            page.screenshot(path=str(out_dir / "10_achievements.png"))
            page.keyboard.press("Escape")
            page.wait_for_timeout(150)

            page.click(".js-btn-customize")
            page.wait_for_timeout(250)
            page.screenshot(path=str(out_dir / "11_customize_vehicle.png"))
            page.click('.hcr-custom-tab[data-cat="driver"]')
            page.wait_for_timeout(200)
            page.click('.hcr-custom-tab[data-cat="pets"]')
            page.wait_for_timeout(250)
            page.screenshot(path=str(out_dir / "12_customize_pets.png"))
            page.click('.hcr-custom-tab[data-cat="pedals"]')
            page.wait_for_timeout(250)
            page.screenshot(path=str(out_dir / "13_customize_pedals.png"))
            # Clicking locked item must NOT spend paintTokens; BACK must cleanly close
            page.locator('[data-custom-item="groove"]').click()
            page.wait_for_timeout(150)
            assert page.evaluate("() => window.__HCR_DEBUG__.getState().paintTokens") == 3
            page.click(".js-back")
            page.wait_for_timeout(150)

            # SETTINGS: verify About disclosure, Escape pops only top modal, toggles persist
            page.click(".js-btn-settings")
            page.wait_for_timeout(250)
            page.screenshot(path=str(out_dir / "14_settings.png"))
            page.click(".js-about")
            page.wait_for_timeout(200)
            about_text = page.locator('[aria-label="About"]').inner_text().upper()
            assert "CLAUDE CLIMB RACING" in about_text and "IP" in about_text, about_text
            assert page.locator('[data-modal="about"]').count() == 1
            page.keyboard.press("Escape")
            page.wait_for_timeout(150)
            # Settings should STILL be open after popping About!
            modals_after_esc = page.evaluate("() => ({ dom: [...document.querySelectorAll('[data-modal]')].map(e => e.dataset.modal), active: window.__HCR_DEBUG__.getState().activeModal, mode: window.__HCR_DEBUG__.getState().mode })")
            assert page.locator('[data-modal="settings"]').count() == 1 and page.locator('[data-modal="about"]').count() == 0, (
                f"Escape stack mismatch: {modals_after_esc}"
            )
            page.click('[data-setting="drawDirt"]')
            page.click('[data-setting="music"]')
            page.click('[data-setting="sounds"]')
            page.click('[data-setting="showPedals"]')
            page.wait_for_timeout(200)
            page.reload(wait_until="networkidle")
            dismiss_splash_if_present(page)
            rs = page.evaluate("() => window.__HCR_DEBUG__.getState().settings")
            assert rs["drawDirt"] is False and rs["music"] is False and rs["sounds"] is False and rs["showPedals"] is False, rs
            results["settings_persisted_all"] = True
            # Restore defaults before gameplay screenshots
            page.click(".js-btn-settings")
            page.wait_for_timeout(200)
            for key in ("drawDirt", "music", "sounds", "showPedals"):
                page.click(f'[data-setting="{key}"]')
            page.click(".js-close")
            page.wait_for_timeout(150)

            # 7. Gameplay start + main-theme.mp3 crossfade verification!
            page.click('.js-tab[data-tab="vehicle"]')
            page.wait_for_timeout(200)
            page.click(".js-btn-start")
            page.wait_for_timeout(750)
            main_audio = page.evaluate(
                """() => (window.__HCR_AUDIOS__ || []).map(a => ({
                  src: a.currentSrc || a.src,
                  paused: a.paused,
                  volume: Number(a.volume.toFixed(3))
                })).find(a => a.src.includes('main-theme.mp3'))"""
            )
            assert main_audio and not main_audio["paused"] and main_audio["volume"] > 0.1, main_audio
            results["main_audio_playback"] = main_audio
            page.screenshot(path=str(out_dir / "15_play_start.png"))

            # Pedal driving via hit-rect
            gas = page.evaluate("() => window.__HCR_DEBUG__.getHitRects().gas")
            page.mouse.move(gas["x"] + gas["w"] / 2, gas["y"] + gas["h"] / 2)
            page.mouse.down()
            page.wait_for_timeout(1700)
            page.mouse.up()
            mid = page.evaluate("() => window.__HCR_DEBUG__.getState()")
            assert mid["x"] > 5, mid
            page.screenshot(path=str(out_dir / "16_play_driving.png"))

            # Nitro + sky callout
            page.keyboard.down("ArrowRight")
            page.keyboard.press("Shift")
            page.wait_for_timeout(450)
            page.screenshot(path=str(out_dir / "17_play_nitro.png"))

            # Bridge approach
            bridge_shot = False
            deadline = time.time() + 24.0
            while time.time() < deadline:
                st = page.evaluate("() => window.__HCR_DEBUG__.getState()")
                if st["mode"] in ("second_chance", "gameover"):
                    break
                if st["angle"] < -0.35:
                    page.keyboard.up("ArrowRight")
                    page.keyboard.down("ArrowLeft")
                else:
                    page.keyboard.up("ArrowLeft")
                    page.keyboard.down("ArrowRight")
                if not bridge_shot and 112 <= st["x"] <= 136:
                    page.screenshot(path=str(out_dir / "18_play_bridge.png"))
                    bridge_shot = True
                    results["bridge_x"] = round(st["x"], 2)
                    break
                page.wait_for_timeout(90)
            page.keyboard.up("ArrowRight")
            page.keyboard.up("ArrowLeft")
            assert bridge_shot, "Did not reach wooden suspension bridge within timeout!"

            # Pause / Resume
            cur = page.evaluate("() => window.__HCR_DEBUG__.getState()")
            assert cur["mode"] == "running"
            page.keyboard.press("p")
            page.wait_for_timeout(200)
            assert page.evaluate("() => window.__HCR_DEBUG__.getState().mode") == "paused"
            page.screenshot(path=str(out_dir / "19_play_pause.png"))
            page.keyboard.press("p")
            page.wait_for_timeout(150)
            assert page.evaluate("() => window.__HCR_DEBUG__.getState().mode") == "running"
            results["pause_resume_ok"] = True

            # Crash -> Second Chance -> Game Over Polaroid (strictly asserted!)
            crash_deadline = time.time() + 34.0
            while time.time() < crash_deadline:
                st = page.evaluate("() => window.__HCR_DEBUG__.getState()")
                if st["mode"] == "second_chance":
                    page.screenshot(path=str(out_dir / "20_second_chance.png"))
                    page.click(".js-skip-btn")
                    page.wait_for_timeout(450)
                    break
                if st["mode"] == "gameover":
                    break
                if st["angle"] < -0.15 or (int(time.time() * 4) % 2 == 0):
                    page.keyboard.up("ArrowLeft")
                    page.keyboard.down("ArrowRight")
                else:
                    page.keyboard.up("ArrowRight")
                    page.keyboard.down("ArrowLeft")
                page.wait_for_timeout(110)
            page.keyboard.up("ArrowRight")
            page.keyboard.up("ArrowLeft")

            end_state = page.evaluate("() => window.__HCR_DEBUG__.getState()")
            assert end_state["mode"] == "gameover", f"Did not reach gameover: {end_state}"
            img_info = page.evaluate(
                "() => { const im = document.querySelector('.hcr-polaroid img'); return { src: im ? im.src : '', w: im ? im.naturalWidth : 0 }; }"
            )
            assert img_info["src"].startswith("data:image/") and len(img_info["src"]) > 2000 and img_info["w"] > 100
            polaroid_brand = page.locator(".hcr-polaroid-brand").inner_text().upper()
            assert "CLAUDE CLIMB" in polaroid_brand and "RACING" in polaroid_brand
            results["polaroid_present"] = True
            results["polaroid_bytes"] = len(img_info["src"])
            page.screenshot(path=str(out_dir / "21_gameover_polaroid.png"))
            page.click(".js-menu")
            page.wait_for_timeout(300)

            # Unlock Super Hill Climber (10 coins!) & verify play
            page.click('.js-tab[data-tab="vehicle"]')
            page.wait_for_timeout(200)
            page.click('.hcr-carousel-arrow.next[aria-label="Next vehicle"]')
            page.wait_for_timeout(200)
            page.locator('[data-unlock-vehicle="super_hill_climber"]').click()
            page.wait_for_timeout(250)
            assert "super_hill_climber" in page.evaluate("() => window.__HCR_DEBUG__.getState().unlockedVehicles")
            results["super_hc_unlocked"] = True
            page.screenshot(path=str(out_dir / "22_super_hc_menu.png"))

            # Multi-viewport responsive checks (1920x1080, 1280x576, 844x390, 390x844)
            for (vw, vh, shot_prefix) in (
                (1920, 1080, "vp_1920x1080"),
                (1280, 576, "vp_1280x576"),
                (844, 390, "vp_844x390"),
                (390, 844, "vp_390x844"),
            ):
                page.set_viewport_size({"width": vw, "height": vh})
                page.wait_for_timeout(250)
                check_no_overflow(page, f"{shot_prefix}_menu")
                if (vw, vh) in ((1280, 576), (390, 844)):
                    page.screenshot(path=str(out_dir / f"{shot_prefix}_menu.png"))
                page.click(".js-btn-start")
                page.wait_for_timeout(300)
                check_no_overflow(page, f"{shot_prefix}_play")
                if (vw, vh) in ((1280, 576), (844, 390), (390, 844)):
                    page.screenshot(path=str(out_dir / f"{shot_prefix}_play.png"))
                page.keyboard.press("p")
                page.wait_for_timeout(150)
                page.click(".js-menu-btn")
                page.wait_for_timeout(200)

            # Corrupt localStorage reload recovery + Reset Save check
            page.evaluate("() => localStorage.setItem('hcr_clone_save_v1', '{broken')")
            page.reload(wait_until="networkidle")
            dismiss_splash_if_present(page)
            rec = page.evaluate("() => window.__HCR_DEBUG__.getState()")
            assert rec["totalCoins"] == 0 and rec["totalGems"] == 50, rec
            backup = page.evaluate("() => localStorage.getItem('hcr_clone_save_v1_corrupt')")
            assert backup == "{broken", f"Corrupt backup missing: {backup!r}"
            results["corrupt_reload_recovered"] = True

            browser.close()
    finally:
        stop_process_tree(server)

    results["console_errors"] = console_errors
    results["page_errors"] = page_errors
    results["failed_requests"] = failed_requests
    print(json.dumps(results, indent=2))

    if console_errors or page_errors or failed_requests:
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
