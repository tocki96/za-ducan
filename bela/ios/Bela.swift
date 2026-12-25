// Bela za iPhone: igra je u aplikaciji (mapa www), a ovdje je samo prozor u kojem se vrti. Slaže se s izradi.sh, na Macu.
import UIKit
import WebKit

@main final class AppDelegate: UIResponder, UIApplicationDelegate {
  func application(_ app: UIApplication, didFinishLaunchingWithOptions o: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
    app.isIdleTimerDisabled = true                              // zaslon se ne gasi usred partije, kao ni na Androidu
    return true
  }
  func application(_ app: UIApplication, configurationForConnecting s: UISceneSession, options: UIScene.ConnectionOptions) -> UISceneConfiguration {
    let c = UISceneConfiguration(name: nil, sessionRole: s.role); c.delegateClass = SceneDelegate.self; return c
  }
}
final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
  var window: UIWindow?
  func scene(_ scene: UIScene, willConnectTo s: UISceneSession, options: UIScene.ConnectionOptions) {
    guard let w = scene as? UIWindowScene else { return }
    window = UIWindow(windowScene: w); window!.rootViewController = Game(); window!.makeKeyAndVisible()
  }
}

let home = URL(string: "bela://localhost/index.html")!, felt = UIColor(red: 15 / 255, green: 86 / 255, blue: 55 / 255, alpha: 1)

/// Datoteke igre iz aplikacije. Adresa je bela://localhost, da se spremljene partije ne pomiješaju ni s čim s interneta.
final class Files: NSObject, WKURLSchemeHandler {
  let types = ["html": "text/html; charset=utf-8", "js": "text/javascript; charset=utf-8", "webp": "image/webp", "png": "image/png", "woff2": "font/woff2", "webmanifest": "application/manifest+json"]
  func webView(_ v: WKWebView, start task: WKURLSchemeTask) {
    let url = task.request.url!, root = Bundle.main.resourceURL!.appendingPathComponent("www").standardizedFileURL
    let file = root.appendingPathComponent(url.path).standardizedFileURL
    let data = file.path.hasPrefix(root.path + "/") ? try? Data(contentsOf: file) : nil
    let head = ["Content-Type": types[file.pathExtension] ?? "text/plain", "Content-Length": String(data?.count ?? 0), "Cache-Control": "no-cache"]
    task.didReceive(HTTPURLResponse(url: url, statusCode: data == nil ? 404 : 200, httpVersion: "HTTP/1.1", headerFields: head)!)
    if let d = data { task.didReceive(d) }
    task.didFinish()
  }
  func webView(_ v: WKWebView, stop task: WKURLSchemeTask) {}
}

/// Igri kaže da je već instalirana, a „Pošalji poveznicu” otvara iPhoneov izbor.
let setup = """
window.BelaIOS = true;
Object.defineProperty(navigator, "standalone", { value: true });
Object.defineProperty(navigator, "share", { value: d => { webkit.messageHandlers.bela.postMessage([d.text, d.url].filter(Boolean).join("\\n")); return Promise.resolve(); } });
"""

final class Game: UIViewController, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
  var web: WKWebView!
  override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }
  override var prefersHomeIndicatorAutoHidden: Bool { true }
  override var supportedInterfaceOrientations: UIInterfaceOrientationMask { .all }

  override func viewDidLoad() {
    let c = WKWebViewConfiguration()
    c.setURLSchemeHandler(Files(), forURLScheme: "bela")
    c.mediaTypesRequiringUserActionForPlayback = []
    c.userContentController.add(self, name: "bela")
    c.userContentController.addUserScript(WKUserScript(source: setup, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    web = WKWebView(frame: view.bounds, configuration: c)
    web.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    web.navigationDelegate = self; web.uiDelegate = self
    web.isOpaque = false; web.backgroundColor = felt; view.backgroundColor = felt
    web.scrollView.contentInsetAdjustmentBehavior = .never; web.scrollView.bounces = false       // rubove oko izreza za kameru uređuje sama igra
    view.addSubview(web); web.load(URLRequest(url: home))
  }

  /// Poziv za stol: otvori izbor kome ga poslati.
  func userContentController(_ u: WKUserContentController, didReceive m: WKScriptMessage) {
    guard let t = m.body as? String else { return }
    let s = UIActivityViewController(activityItems: [t], applicationActivities: nil)
    s.popoverPresentationController?.sourceView = view; s.popoverPresentationController?.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
    present(s, animated: true)
  }
  /// U aplikaciji ostaje samo igra, a sve poveznice otvara Safari.
  func webView(_ v: WKWebView, decidePolicyFor a: WKNavigationAction, decisionHandler done: @escaping (WKNavigationActionPolicy) -> Void) {
    guard let u = a.request.url else { return done(.cancel) }
    if u.scheme == "bela" { return done(.allow) }
    if u.scheme == "https" { UIApplication.shared.open(u) }
    done(.cancel)
  }
  func webView(_ v: WKWebView, createWebViewWith c: WKWebViewConfiguration, for a: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
    if let u = a.request.url, u.scheme == "https" { UIApplication.shared.open(u) }
    return nil
  }
  func webViewWebContentProcessDidTerminate(_ v: WKWebView) { v.load(URLRequest(url: home)) }    // iPhone je u pozadini oslobodio memoriju; partija je spremljena

#if PROVJERA
  /// Samo za simulator: kad se igra učita, izvrti provjera.js i zapiši rezultat u Documents/provjera.txt.
  func webView(_ v: WKWebView, didFinish n: WKNavigation!) {
    let out = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].appendingPathComponent("provjera.txt")
    let js = try! String(contentsOf: Bundle.main.url(forResource: "provjera", withExtension: "js")!)
    DispatchQueue.main.asyncAfter(deadline: .now() + 5) {
      self.web.callAsyncJavaScript(js, arguments: [:], in: nil, in: .page) { r in
        var t = ""; switch r { case .success(let v): t = "\(v)"; case .failure(let e): t = "PAD \(e)" }
        try? t.write(to: out, atomically: true, encoding: .utf8)
        DispatchQueue.main.asyncAfter(deadline: .now() + 12) { if #available(iOS 16, *) { self.view.window?.windowScene?.requestGeometryUpdate(.iOS(interfaceOrientations: .landscapeRight)) } }
      }
    }
  }
#endif
}
