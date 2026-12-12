"""Recorrido de navegador limitado al servidor efímero de CI."""
import os

from playwright.sync_api import expect, sync_playwright

base = "http://127.0.0.1:8080"
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ["CHROME_BIN"], headless=True)
    page = browser.new_page(viewport={"width": 1440, "height": 900})
    page.set_default_timeout(15000)
    page.on("pageerror", lambda error: print("Error de interfaz", error))
    page.on("response", lambda response: print("API", response.status, response.url, response.text()[:300])
            if "/api/tarjetas?" in response.url else None)
    page.route("https://cdnjs.cloudflare.com/**", lambda route: route.abort())
    page.goto(base)
    page.get_by_label("Usuario", exact=True).fill("operador_ci")
    page.get_by_label("Contraseña", exact=True).fill(os.environ["DEFAULT_ADMIN_PASSWORD"])
    page.get_by_role("button", name="Entrar al taller").click()
    expect(page.get_by_text("Operación del taller", exact=True)).to_be_visible()
    try:
        page.get_by_text("Cliente simulado", exact=True).first.click()
    except Exception:
        print(page.locator("body").inner_text()[:1400])
        raise
    page.get_by_label("Estante, mesa o casillero").fill("A-03")
    page.get_by_role("button", name="Registrar ubicación").click()
    expect(page.get_by_text("Verifiqué en A-03")).to_be_visible()
    page.get_by_text("Taller", exact=True).click()
    page.get_by_label("Número de serie").fill("SERIE-CI")
    page.get_by_label("Alcance del servicio").fill("Revisión de conectores")
    page.get_by_label("Total COP").fill("50000")
    page.get_by_role("button", name="Guardar expediente").click()
    expect(page.get_by_text("Expediente guardado")).to_be_visible()
    page.on("dialog", lambda dialog: dialog.accept())
    page.get_by_role("button", name="Generar enlace privado").click()
    link = page.get_by_label("Enlace de seguimiento").input_value()
    assert link.startswith(base + "/#/seguimiento/")
    public = browser.new_page(viewport={"width": 390, "height": 844})
    public.route("https://cdnjs.cloudflare.com/**", lambda route: route.abort())
    public.on("dialog", lambda dialog: dialog.accept())
    public.goto(link)
    expect(public.get_by_text("Revisión de conectores")).to_be_visible()
    public.get_by_role("button", name="Aprobar", exact=True).click()
    expect(public.get_by_text("Cotización aprobada")).to_be_visible()
    browser.close()
