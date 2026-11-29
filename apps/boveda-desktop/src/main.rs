#![cfg_attr(target_os = "windows", windows_subsystem = "windows")]

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;
use std::process::Command;

use rfd::{MessageButtons, MessageDialog, MessageDialogResult, MessageLevel};
use tao::{
    event::{Event, WindowEvent},
    event_loop::{ControlFlow, EventLoop},
    window::{Icon, WindowBuilder},
};
use wry::WebViewBuilder;

const PANEL_URL: &str = "http://127.0.0.1:4320/#inicio";
const STARTER: &str = r"D:\Documentos\Boveda Personal\herramientas\iniciar_servicios_boveda.ps1";

fn set_pixel(pixels: &mut [u8], x: i32, y: i32, color: [u8; 4]) {
    const SIDE: i32 = 64;
    if !(0..SIDE).contains(&x) || !(0..SIDE).contains(&y) {
        return;
    }
    let start = ((y * SIDE + x) * 4) as usize;
    pixels[start..start + 4].copy_from_slice(&color);
}

fn app_icon() -> Result<Icon, Box<dyn std::error::Error>> {
    const SIDE: u32 = 64;
    const DARK: [u8; 4] = [10, 10, 12, 255];
    const BORDER: [u8; 4] = [50, 50, 58, 255];
    const LIGHT: [u8; 4] = [244, 244, 246, 255];
    const ACCENT: [u8; 4] = [0, 229, 153, 255];
    let mut pixels = vec![0_u8; (SIDE * SIDE * 4) as usize];
    for y in 0..SIDE as i32 {
        for x in 0..SIDE as i32 {
            set_pixel(&mut pixels, x, y, DARK);
        }
    }
    for point in 4..60 {
        set_pixel(&mut pixels, point, 4, BORDER);
        set_pixel(&mut pixels, point, 59, BORDER);
        set_pixel(&mut pixels, 4, point, BORDER);
        set_pixel(&mut pixels, 59, point, BORDER);
    }
    for y in 16..49 {
        for x in 17..27 {
            set_pixel(&mut pixels, x, y, LIGHT);
        }
    }
    for (cx, cy) in [(28_i32, 24_i32), (28_i32, 40_i32)] {
        for y in (cy - 10)..=(cy + 10) {
            for x in (cx - 10)..=(cx + 10) {
                if (x - cx).pow(2) + (y - cy).pow(2) <= 100 {
                    set_pixel(&mut pixels, x, y, LIGHT);
                }
            }
        }
        for y in (cy - 5)..=(cy + 5) {
            for x in 27..=(cx + 7) {
                if (x - (cx + 2)).pow(2) + (y - cy).pow(2) <= 27 {
                    set_pixel(&mut pixels, x, y, DARK);
                }
            }
        }
    }
    for y in 10_i32..20 {
        for x in 43_i32..53 {
            if (x - 48).pow(2) + (y - 15).pow(2) <= 25 {
                set_pixel(&mut pixels, x, y, ACCENT);
            }
        }
    }
    Ok(Icon::from_rgba(pixels, SIDE, SIDE)?)
}

fn start_services() -> Result<(), String> {
    let mut command = Command::new("powershell.exe");
    command.args([
        "-NoProfile",
        "-WindowStyle",
        "Hidden",
        "-ExecutionPolicy",
        "Bypass",
        "-File",
        STARTER,
        "-EjecutarRevision",
    ]);
    #[cfg(target_os = "windows")]
    command.creation_flags(0x08000000); // CREATE_NO_WINDOW
    let status = command
        .status()
        .map_err(|error| format!("No se pudo iniciar Bóveda: {error}"))?;
    if status.success() {
        Ok(())
    } else {
        Err("No se pudieron preparar los servicios locales.".into())
    }
}

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let should_start = MessageDialog::new()
        .set_level(MessageLevel::Info)
        .set_title("Bóveda Personal")
        .set_description("¿Querés iniciar los servicios locales y ejecutar la revisión de IA?")
        .set_buttons(MessageButtons::YesNo)
        .show();
    if should_start != MessageDialogResult::Yes {
        return Ok(());
    }
    if let Err(message) = start_services() {
        MessageDialog::new()
            .set_level(MessageLevel::Error)
            .set_title("Bóveda Personal")
            .set_description(&message)
            .set_buttons(MessageButtons::Ok)
            .show();
        return Ok(());
    }

    let event_loop = EventLoop::new();
    let window = WindowBuilder::new()
        .with_title("Bóveda Personal")
        .with_inner_size(tao::dpi::LogicalSize::new(1280.0, 860.0))
        .with_window_icon(Some(app_icon()?))
        .build(&event_loop)?;
    let _webview = WebViewBuilder::new().with_url(PANEL_URL).build(&window)?;
    event_loop.run(move |event, _, control_flow| {
        *control_flow = ControlFlow::Wait;
        if let Event::WindowEvent {
            event: WindowEvent::CloseRequested,
            ..
        } = event
        {
            *control_flow = ControlFlow::Exit;
        }
    });
}
