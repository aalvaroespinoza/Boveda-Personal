fn main() {
    let mut resources = winres::WindowsResource::new();
    resources.set_icon("assets\\boveda.ico");
    resources.set_manifest_file("app.manifest");
    resources
        .compile()
        .expect("No se pudo incluir el manifiesto Windows");
}
