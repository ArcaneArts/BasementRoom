import UIKit
import WebKit

/// Shows the bundled planner and does what a web view can't: PDF export, share sheets, haptics and durable storage.
/// The JavaScript side of `call` is native.js.
final class Planner: UIViewController, WKScriptMessageHandlerWithReply, WKNavigationDelegate, WKUIDelegate {
    private let page = Bundle.main.url(forResource: "index", withExtension: "html")!
    private let planKey = "plan"
    private let impact = UIImpactFeedbackGenerator(style: .light)
    private let outcome = UINotificationFeedbackGenerator()

    private lazy var web: WKWebView = {
        let configuration = WKWebViewConfiguration()
        configuration.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "boardplan")
        let web = WKWebView(frame: .zero, configuration: configuration)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.isOpaque = false
        web.backgroundColor = .clear
        web.scrollView.backgroundColor = .clear
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.scrollView.bounces = false
        web.allowsLinkPreview = false
        #if DEBUG
        web.isInspectable = true
        #endif
        return web
    }()

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor(named: "Paper")
        web.frame = view.bounds
        web.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        view.addSubview(web)
        load()
    }

    /// Hands the saved plan to the page before its own script runs.
    private func load() {
        let plan = UserDefaults.standard.string(forKey: planKey)
        let literal = plan.flatMap { try? JSONEncoder().encode($0) }.map { String(decoding: $0, as: UTF8.self) } ?? "null"
        let scripts = web.configuration.userContentController
        scripts.removeAllUserScripts()
        scripts.addUserScript(WKUserScript(source: "window.savedPlan = \(literal)", injectionTime: .atDocumentStart, forMainFrameOnly: true))
        web.loadFileURL(page, allowingReadAccessTo: page)
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { load() }

    // MARK: Requests from the page

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) async -> (Any?, String?) {
        guard let body = message.body as? [String: Any], let action = body["action"] as? String else { return (nil, "Bad request") }
        let text = body["text"] as? String ?? ""
        do {
            switch action {
            case "save": UserDefaults.standard.set(text, forKey: planKey)
            case "theme": view.window?.overrideUserInterfaceStyle = ["Light": .light, "Dark": .dark][text] ?? .unspecified
            case "tick": impact.impactOccurred()
            case "confirm": outcome.notificationOccurred(.success)
            case "copy": UIPasteboard.general.string = text
            case "share": share(URL(string: text) ?? text)
            case "file": share(try write(Data(text.utf8), to: body["name"] as? String ?? "plan.json"))
            case "pdf": share(try write(pdf(), to: "Basement plan.pdf"))
            default: return (nil, "Unknown action \(action)")
            }
            return (nil, nil)
        } catch {
            return (nil, error.localizedDescription)
        }
    }

    private func write(_ data: Data, to name: String) throws -> URL {
        let url = FileManager.default.temporaryDirectory.appending(path: name)
        try data.write(to: url, options: .atomic)
        return url
    }

    private func share(_ item: Any) {
        present(UIActivityViewController(activityItems: [item], applicationActivities: nil), animated: true)
    }

    private func pdf() -> Data {
        let renderer = LetterRenderer()
        renderer.addPrintFormatter(web.viewPrintFormatter(), startingAtPageAt: 0)
        return UIGraphicsPDFRenderer(bounds: renderer.paperRect).pdfData { context in
            renderer.prepare(forDrawingPages: NSRange(location: 0, length: renderer.numberOfPages))
            for index in 0..<renderer.numberOfPages {
                context.beginPage()
                renderer.drawPage(at: index, in: renderer.paperRect)
            }
        }
    }

    // MARK: Web links open in the browser

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard let url = action.request.url, !url.isFileURL else { return .allow }
        if action.navigationType == .linkActivated { await UIApplication.shared.open(url) }
        return .cancel
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = action.request.url { UIApplication.shared.open(url) }
        return nil
    }
}

/// US Letter with half-inch margins. native.js turns off the page margins in style.css.
private final class LetterRenderer: UIPrintPageRenderer {
    override var paperRect: CGRect { CGRect(x: 0, y: 0, width: 612, height: 792) }
    override var printableRect: CGRect { paperRect.insetBy(dx: 36, dy: 36) }
}
