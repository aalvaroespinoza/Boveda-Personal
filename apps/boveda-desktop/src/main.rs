#![cfg_attr(target_os = "windows", windows_subsystem = "windows")]

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;
use std::process::Command;

use rfd::{MessageButtons, MessageDialog, MessageDialogResult, MessageLevel};
use tao::{
    event::{Event, WindowEvent},
    event_loop::{ControlFlow, EventLoop},
    window::WindowBuilder,
};
use wry::WebViewBuilder;

const PANEL_URL: &str = "http://127.0.0.1:4320/#inicio";
const STARTER: &str = r"D:\Documentos\Boveda Personal\herramientas\iniciar_servicios_boveda.ps1";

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
