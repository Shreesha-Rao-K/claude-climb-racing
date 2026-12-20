import json
import os
import subprocess
import sys
import time
import urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

PROJECT_DIR = Path(r"D:\hill climb racing\hill-climb-racing-web-clone")
OUT_DIR = Path(r"C:\Users\ASUS\.gemini\antigravity\brain\53716241-328a-4dfc-acc4-d6b741f7ab7d\screenshots")
PORT = 4173
BASE_URL = f"http://127.0.0.1:{PORT}/"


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


def dismiss_splash_if_present(page) -> None:
    try:
        if page.evaluate("() => Boolean(window.__HCR_DEBUG__?.getState().splashActive)"):
            btn = page.locator('[data-testid="splash-play-btn"]')
            if btn.count() > 0:
                btn.click(timeout=3000)
            else:
                page.locator(".hcr-splash").click(force=True, timeout=2000)
    except Exception:
        pass
    page.wait_for_function("() => !window.__HCR_DEBUG__?.getState().splashActive", timeout=5000)
    page.wait_for_timeout(450)


def main() -> int:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    server = subprocess.Popen(
        ["cmd", "/c", "npx", "vite", "preview", "--host", "127.0.0.1", "--port", str(PORT), "--strictPort"],
        cwd=str(PROJECT_DIR),
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )

    console_errors: list[str] = []
    page_errors: list[str] = []
    failed_requests: list[str] = []
    results: dict[str, object] = {}

    try:
        wait_for_server(BASE_URL, 25.0)
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True, channel="chrome")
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
                resp = page.request.get(f"{BASE_URL}audio/{name}")
                body = resp.body()
                audio_checks[name] = {"status": resp.status, "bytes": len(body)}
                assert resp.status == 200, f"Audio {name} HTTP {resp.status}"
                assert len(body) > 100000, f"Audio {name} unexpectedly small: {len(body)}"
            results["audio"] = audio_checks

            # 1. Load app -> Splash screen MUST stay active >2s with no auto-advance
            page.goto(BASE_URL, wait_until="networkidle")
            page.wait_for_timeout(2300)
            title = page.title()
            assert title == "Claude Climb Racing", f"Unexpected document.title: {title}"
            aria_label = page.locator("#game-canvas").get_attribute("aria-label")
            assert aria_label == "Claude Climb Racing game canvas", f"Unexpected aria-label: {aria_label}"
            splash_text = page.locator(".hcr-splash-logo").inner_text().upper()
            assert "CLAUDE CLIMB" in splash_text and "RACING" in splash_text and "HILL CLIMB" not in splash_text, (
                f"Unexpected splash logo text: {splash_text!r}"
            )
            results["title"] = title
            results["splash_logo"] = splash_text.replace("\n", " ")
            state0 = page.evaluate("() => window.__HCR_DEBUG__.getState()")
            assert state0["splashActive"] is True, "Splash auto-advanced without user gesture!"
            assert state0["audioUnlocked"] is False, "Audio unlocked before user gesture!"
            assert state0["totalCoins"] == 0, f"Fresh coins expected 0, got {state0['totalCoins']}"
            assert state0["totalGems"] == 50, f"Fresh gems expected 50, got {state0['totalGems']}"
            assert state0["paintTokens"] == 2, f"Fresh paint expected 2, got {state0['paintTokens']}"
            assert len(state0["playerId"]) >= 32, f"Bad playerId: {state0['playerId']}"
            page.screenshot(path=str(OUT_DIR / "01_splash.png"))
            results["splash_stayed_active_2_3s"] = True

            # Click PLAY button on splash to unlock audio synchronously & enter menu
            page.click('[data-testid="splash-play-btn"]')
            page.wait_for_timeout(750)
            post_splash = page.evaluate("() => window.__HCR_DEBUG__.getState()")
            assert post_splash["splashActive"] is False, "Splash did not dismiss on PLAY click!"
            assert post_splash["audioUnlocked"] is True, "Audio did not unlock on PLAY click!"
            audio_state = page.evaluate(
                """() => (window.__HCR_AUDIOS__ || []).map(a => ({
                  src: a.currentSrc || a.src,
                  paused: a.paused,
                  volume: Number(a.volume.toFixed(3)),
                  currentTime: Number(a.currentTime.toFixed(3)),
                  error: a.error ? a.error.message : null
                }))"""
            )
            menu_track = next((a for a in audio_state if "menu-theme.mp3" in a["src"]), None)
            assert menu_track is not None, f"menu-theme.mp3 element missing: {audio_state}"
            assert menu_track["paused"] is False, f"menu-theme.mp3 is still paused after PLAY click: {menu_track}"
            assert menu_track["volume"] > 0.2, f"menu-theme.mp3 did not fade in: {menu_track}"
            results["menu_audio_playback"] = menu_track
            results["audio_unlocked_after_play"] = True
            page.screenshot(path=str(OUT_DIR / "02_menu_vehicle.png"))

            # 2. STAGE carousel: Countryside & Seasons
            page.click('.js-tab[data-tab="stage"]')
            page.wait_for_timeout(250)
            page.screenshot(path=str(OUT_DIR / "03_menu_stage_countryside.png"))
            page.click('.hcr-carousel-arrow.next[aria-label="Next stage"]')
            page.wait_for_timeout(250)
            page.screenshot(path=str(OUT_DIR / "04_menu_stage_seasons.png"))

            # 3. TUNE panel + Upgrade Detail Popup
            page.click('.js-tab[data-tab="tune"]')
            page.wait_for_timeout(250)
            page.screenshot(path=str(OUT_DIR / "05_menu_tune.png"))
            page.click('.hcr-tune-card[aria-label^="ENGINE"]')
            page.wait_for_timeout(250)
            page.screenshot(path=str(OUT_DIR / "06_upgrade_popup.png"))
            page.click('.js-close')
            page.wait_for_timeout(200)

            # 4. SHOP tab (claim free Daily Supply Crate!)
            page.click('.js-tab[data-tab="shop"]')
            page.wait_for_timeout(250)
            page.screenshot(path=str(OUT_DIR / "07_menu_shop.png"))
            # Claim daily supply crate (gives +5000 coins, +20 gems, +1 paint)
            crate_btn = page.locator(".hcr-shop-card .js-redeem").first
            if crate_btn.is_enabled():
                crate_btn.click()
                page.wait_for_timeout(250)
            after_crate = page.evaluate("() => window.__HCR_DEBUG__.getState()")
            results["after_crate"] = {
                "coins": after_crate["totalCoins"],
                "gems": after_crate["totalGems"],
                "paint": after_crate["paintTokens"],
            }

            # 5. BUY BOOSTER? modal (buy 1x Nitro Booster for 30 gems)
            page.click(".js-btn-boosters")
            page.wait_for_timeout(250)
            page.screenshot(path=str(OUT_DIR / "08_booster_popup.png"))
            gems_before_nitro = page.evaluate("() => window.__HCR_DEBUG__.getState().totalGems")
            page.click('.hcr-modal-panel .js-buy')
            page.wait_for_timeout(250)
            after_nitro = page.evaluate("() => window.__HCR_DEBUG__.getState()")
            assert after_nitro["boosters"]["nitro"] >= 1, "Nitro booster was not bought"
            assert after_nitro["totalGems"] == gems_before_nitro - 30, (
                f"Expected gems {gems_before_nitro - 30}, got {after_nitro['totalGems']}"
            )
            page.click('.hcr-modal-close.js-close')
            page.wait_for_timeout(200)

            # 6. DAILY MISSIONS modal
            page.click(".js-btn-missions")
            page.wait_for_timeout(250)
            page.screenshot(path=str(OUT_DIR / "09_daily_missions.png"))
            page.click(".js-close")
            page.wait_for_timeout(200)

            # 7. ACHIEVEMENTS modal
            page.click(".js-btn-achievements")
            page.wait_for_timeout(250)
            page.screenshot(path=str(OUT_DIR / "10_achievements.png"))
            page.click(".js-close")
            page.wait_for_timeout(200)

            # 8. CUSTOMIZE modal (visit all 4 tabs!)
            page.click(".js-btn-customize")
            page.wait_for_timeout(250)
            page.screenshot(path=str(OUT_DIR / "11_customize_vehicle.png"))
            page.click('.hcr-custom-tab[data-cat="driver"]')
            page.wait_for_timeout(200)
            page.click('.hcr-custom-tab[data-cat="pets"]')
            page.wait_for_timeout(250)
            page.screenshot(path=str(OUT_DIR / "12_customize_pets.png"))
            page.click('.hcr-custom-tab[data-cat="pedals"]')
            page.wait_for_timeout(250)
            page.screenshot(path=str(OUT_DIR / "13_customize_pedals.png"))
            page.click(".js-apply")
            page.wait_for_timeout(200)

            # 9. SETTINGS modal + About branding + reload persistence check
            page.click(".js-btn-settings")
            page.wait_for_timeout(250)
            page.screenshot(path=str(OUT_DIR / "14_settings.png"))
            page.click(".js-about")
            page.wait_for_timeout(200)
            about_text = page.locator('[aria-label="About"]').inner_text().upper()
            assert "CLAUDE CLIMB RACING" in about_text and "HILL CLIMB RACING" not in about_text, (
                f"Unexpected About modal text: {about_text!r}"
            )
            results["about_branding_ok"] = True
            page.locator('[aria-label="About"] .js-close').click()
            page.wait_for_timeout(150)
            page.click('[data-setting="drawDirt"]')
            page.click('[data-setting="music"]')
            page.wait_for_timeout(200)
            page.reload(wait_until="networkidle")
            page.wait_for_timeout(200)
            dismiss_splash_if_present(page)
            reloaded_settings = page.evaluate("() => window.__HCR_DEBUG__.getState().settings")
            assert reloaded_settings["drawDirt"] is False, "drawDirt toggle did not persist!"
            assert reloaded_settings["music"] is False, "music toggle did not persist!"
            results["settings_persisted"] = True
            # Restore drawDirt & music to true so screenshots show full dirt detail
            page.click(".js-btn-settings")
            page.wait_for_timeout(200)
            page.click('[data-setting="drawDirt"]')
            page.click('[data-setting="music"]')
            page.wait_for_timeout(150)
            page.click(".js-close")
            page.wait_for_timeout(200)

            # Switch back to VEHICLE tab and unlock Super Hill Climber (we have coins from crate!)
            page.click('.js-tab[data-tab="vehicle"]')
            page.wait_for_timeout(250)
            # Verify vehicle tab looks clean, then test gameplay start with Hill Climber first!
            page.click(".js-btn-start")
            page.wait_for_timeout(450)
            start_state = page.evaluate("() => window.__HCR_DEBUG__.getState()")
            results["play_start"] = {
                "x": start_state["x"],
                "y": start_state["y"],
                "angle": start_state["angle"],
                "fuel": start_state["fuel"],
                "nextFuelDist": start_state["nextFuelDist"],
            }
            page.screenshot(path=str(OUT_DIR / "15_play_start.png"))

            # Test pedal pointer tap on actual GAS hit rect!
            hit_rects = page.evaluate("() => window.__HCR_DEBUG__.getHitRects()")
            gas = hit_rects["gas"]
            assert gas["w"] > 20 and gas["h"] > 20, f"Invalid GAS hit rect: {gas}"
            page.mouse.move(gas["x"] + gas["w"] / 2, gas["y"] + gas["h"] / 2)
            page.mouse.down()
            page.wait_for_timeout(1800)
            page.mouse.up()
            mid_state = page.evaluate("() => window.__HCR_DEBUG__.getState()")
            assert mid_state["x"] > 5, f"Pedal driving did not advance x: {mid_state}"
            results["after_pedal_drive"] = {
                "x": round(mid_state["x"], 2),
                "runCoins": mid_state["runCoins"],
                "nextFuelDist": mid_state["nextFuelDist"],
            }
            page.screenshot(path=str(OUT_DIR / "16_play_driving.png"))

            # Trigger Nitro via Shift key and capture flame + boost gauge!
            page.keyboard.down("ArrowRight")
            page.keyboard.press("Shift")
            page.wait_for_timeout(450)
            page.screenshot(path=str(OUT_DIR / "17_play_nitro.png"))

            # Continue driving to reach wooden suspension bridge (~110-130m)
            bridge_shot_taken = False
            start_loop = time.time()
            while time.time() - start_loop < 22.0:
                st = page.evaluate("() => window.__HCR_DEBUG__.getState()")
                if st["mode"] in ("second_chance", "gameover"):
                    break
                # Simple balance pilot so we cleanly reach & cross the bridge
                ang = st["angle"]
                if ang < -0.35:
                    page.keyboard.up("ArrowRight")
                    page.keyboard.down("ArrowLeft")
                else:
                    page.keyboard.up("ArrowLeft")
                    page.keyboard.down("ArrowRight")
                if not bridge_shot_taken and 112 <= st["x"] <= 136:
                    page.screenshot(path=str(OUT_DIR / "18_play_bridge.png"))
                    bridge_shot_taken = True
                    results["bridge_x"] = round(st["x"], 2)
                    break
                page.wait_for_timeout(100)
            page.keyboard.up("ArrowRight")
            page.keyboard.up("ArrowLeft")
            results["bridge_shot_taken"] = bridge_shot_taken

            # Test Pause / Resume via P key (if still running)
            cur = page.evaluate("() => window.__HCR_DEBUG__.getState()")
            if cur["mode"] == "running":
                page.keyboard.press("p")
                page.wait_for_timeout(250)
                paused_state = page.evaluate("() => window.__HCR_DEBUG__.getState()")
                assert paused_state["mode"] == "paused", f"Expected paused, got {paused_state['mode']}"
                page.screenshot(path=str(OUT_DIR / "19_play_pause.png"))
                page.keyboard.press("p")
                page.wait_for_timeout(200)
                resumed_state = page.evaluate("() => window.__HCR_DEBUG__.getState()")
                assert resumed_state["mode"] == "running", f"Expected running, got {resumed_state['mode']}"
                results["pause_resume_ok"] = True

            # Drive aggressively using Nitro/gas/brake rocking to induce a real flip crash -> Polaroid
            crash_loop = time.time()
            while time.time() - crash_loop < 32.0:
                st = page.evaluate("() => window.__HCR_DEBUG__.getState()")
                if st["mode"] == "second_chance":
                    page.screenshot(path=str(OUT_DIR / "20_second_chance.png"))
                    page.click(".js-skip-btn")
                    page.wait_for_timeout(450)
                    break
                if st["mode"] == "gameover":
                    break
                # Trigger nitro if available and aggressively pitch backward on uphills / nose-up
                if st["boosters"]["nitro"] > 0:
                    page.keyboard.press("Shift")
                if st["angle"] < -0.15 or (int(time.time() * 4) % 2 == 0):
                    page.keyboard.up("ArrowLeft")
                    page.keyboard.down("ArrowRight")
                else:
                    page.keyboard.up("ArrowRight")
                    page.keyboard.down("ArrowLeft")
                page.wait_for_timeout(120)
            page.keyboard.up("ArrowRight")
            page.keyboard.up("ArrowLeft")

            # Also check if we didn't crash yet, run Super HC uphill w/ alternating gas-brake
            end_state = page.evaluate("() => window.__HCR_DEBUG__.getState()")
            if end_state["mode"] == "running":
                page.keyboard.press("p")
                page.wait_for_timeout(150)
                page.click(".js-menu-btn")
                page.wait_for_timeout(250)
                # Unlock Super HC first if possible, buy 1x nitro if affordable, launch hard!
                cur_menu = page.evaluate("() => window.__HCR_DEBUG__.getState()")
                if cur_menu["totalCoins"] >= 10 and "super_hill_climber" not in cur_menu["unlockedVehicles"]:
                    page.click('.js-tab[data-tab="vehicle"]')
                    page.wait_for_timeout(200)
                    page.click('.hcr-carousel-arrow.next[aria-label="Next vehicle"]')
                    page.wait_for_timeout(200)
                    ub = page.locator('[data-unlock-vehicle="super_hill_climber"]')
                    if ub.count() > 0:
                        ub.click()
                        page.wait_for_timeout(250)
                if cur_menu["totalCoins"] >= 500:
                    page.click('.js-tab[data-tab="tune"]')
                    page.wait_for_timeout(200)
                page.click(".js-btn-start")
                page.wait_for_timeout(350)
                crash2 = time.time()
                while time.time() - crash2 < 25.0:
                    st = page.evaluate("() => window.__HCR_DEBUG__.getState()")
                    if st["mode"] == "second_chance":
                        page.screenshot(path=str(OUT_DIR / "20_second_chance.png"))
                        page.click(".js-skip-btn")
                        page.wait_for_timeout(450)
                        break
                    if st["mode"] == "gameover":
                        break
                    page.keyboard.down("ArrowRight")
                    page.wait_for_timeout(100)
                page.keyboard.up("ArrowRight")
                end_state = page.evaluate("() => window.__HCR_DEBUG__.getState()")
            if end_state["mode"] == "gameover":
                page.wait_for_timeout(350)
                img_src = page.evaluate(
                    "() => { const im = document.querySelector('.hcr-polaroid img'); return im ? im.src.slice(0, 40) : ''; }"
                )
                polaroid_brand = page.locator(".hcr-polaroid-brand").inner_text().upper()
                assert "CLAUDE CLIMB" in polaroid_brand and "RACING" in polaroid_brand, (
                    f"Unexpected Polaroid brand: {polaroid_brand!r}"
                )
                results["polaroid_present"] = img_src.startswith("data:image/")
                results["polaroid_brand"] = polaroid_brand.replace("\n", " ")
                page.screenshot(path=str(OUT_DIR / "21_gameover_polaroid.png"))
                page.click(".js-menu")
                page.wait_for_timeout(350)
            else:
                # If still running after 30s, pause and return to menu cleanly
                results["polaroid_present"] = False
                results["gameover_note"] = f"Did not crash within 30s; x={end_state['x']:.1f}, mode={end_state['mode']}"
                if end_state["mode"] == "running":
                    page.keyboard.press("p")
                    page.wait_for_timeout(200)
                    page.click(".js-menu-btn")
                    page.wait_for_timeout(300)

            # Unlock Super Hill Climber (10 coins!) & verify render
            cur_menu = page.evaluate("() => window.__HCR_DEBUG__.getState()")
            if cur_menu["totalCoins"] >= 10:
                page.click('.js-tab[data-tab="vehicle"]')
                page.wait_for_timeout(250)
                page.click('.hcr-carousel-arrow.next[aria-label="Next vehicle"]')
                page.wait_for_timeout(250)
                unlock_btn = page.locator('[data-unlock-vehicle="super_hill_climber"]')
                if unlock_btn.count() > 0:
                    unlock_btn.click()
                    page.wait_for_timeout(300)
                after_unlock = page.evaluate("() => window.__HCR_DEBUG__.getState()")
                assert "super_hill_climber" in after_unlock["unlockedVehicles"], "Super HC failed to unlock!"
                results["super_hc_unlocked"] = True
                page.screenshot(path=str(OUT_DIR / "22_super_hc_menu.png"))
                page.click(".js-btn-start")
                page.wait_for_timeout(450)
                page.screenshot(path=str(OUT_DIR / "23_super_hc_play.png"))
                page.keyboard.press("p")
                page.wait_for_timeout(200)
                page.click(".js-menu-btn")
                page.wait_for_timeout(250)

            # Responsive layout check at 1280x576
            page.set_viewport_size({"width": 1280, "height": 576})
            page.wait_for_timeout(300)
            page.screenshot(path=str(OUT_DIR / "24_responsive_menu_1280x576.png"))
            page.click(".js-btn-start")
            page.wait_for_timeout(350)
            page.screenshot(path=str(OUT_DIR / "25_responsive_play_1280x576.png"))

            # Verify no horizontal overflow on menu or play
            overflow = page.evaluate("() => document.documentElement.scrollWidth > window.innerWidth")
            results["horizontal_overflow_1280x576"] = overflow

            browser.close()
    finally:
        server.terminate()
        try:
            server.wait(timeout=5)
        except Exception:
            server.kill()

    results["console_errors"] = console_errors
    results["page_errors"] = page_errors
    results["failed_requests"] = failed_requests
    print(json.dumps(results, indent=2))

    if console_errors or page_errors or failed_requests:
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
