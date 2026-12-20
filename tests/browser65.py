"""Run the actual offline WebGL game on desktop Chrome; not a mobile benchmark."""
import functools, http.server, pathlib, threading, shutil, sys
from playwright.sync_api import sync_playwright
root=pathlib.Path(__file__).resolve().parents[1]/"app/src/main/assets"
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*args): pass
server=http.server.ThreadingHTTPServer(("127.0.0.1",0),functools.partial(Quiet,directory=str(root)))
threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 chrome=shutil.which("google-chrome") or shutil.which("chromium")
 if not chrome: raise RuntimeError("No Chrome executable")
 browser=pw.chromium.launch(executable_path=chrome,headless=True,args=["--no-sandbox","--disable-dev-shm-usage","--use-angle=swiftshader","--enable-unsafe-swiftshader"])
 page=browser.new_page(viewport={"width":915,"height":412},has_touch=True)
 errors=[]
 page.on("pageerror",lambda e:errors.append(str(e)))
 page.goto(f"http://127.0.0.1:{server.server_port}/index.html",wait_until="load")
 page.wait_for_function("terrainReady && window.RR_SIMORGH_READY",timeout=60000)
 assert page.evaluate("driveState.wheels.length===4 && gl.getError()===0")
 page.locator("#start").click()
 page.keyboard.down("ArrowUp")
 page.wait_for_function("driveState.u>1",timeout=15000)
 page.keyboard.up("ArrowUp")
 page.locator("#pause").click()
 assert page.evaluate("paused && !keys.gas")
 # Execute deterministic game wrapper against actual game state, then render.
 results=page.evaluate("""() => {
 resetRace();paused=true;
 keys={gas:true};for(let i=0;i<120;i++)physics(1/120);
 const forwards=v>0&&z>0&&driveState.wheels.some(q=>q.spin!==0);
 resetRace();keys={brake:true};for(let i=0;i<180;i++)physics(1/120);
 const reverse=v<0&&driveState.reverse;
 resetRace();absSelect.value='off';absSelect.onchange();
 const absOff=!driveState.abs;absSelect.value='on';absSelect.onchange();
 return {forwards,reverse,absOff,absOn:driveState.abs};
 }""")
 assert all(results.values()),results
 for i in range(4):
  page.locator("#stageSelect").select_option(str(i))
  page.wait_for_function("terrainReady",timeout=60000)
  assert page.evaluate("gl.getError()===0")
 assert not errors,errors
 print("Browser integration passed:",results)
 browser.close()
server.shutdown()
