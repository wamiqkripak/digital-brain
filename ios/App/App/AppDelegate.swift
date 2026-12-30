import UIKit
import Capacitor

@UIApplicationMain
class AppDelegate: UIResponder, UIApplicationDelegate {

    var window: UIWindow?

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        // Override point for customization after application launch.
        return true
    }

    func applicationWillResignActive(_ application: UIApplication) {
        // Sent when the application is about to move from active to inactive state. This can occur for certain types of temporary interruptions (such as an incoming phone call or SMS message) or when the user quits the application and it begins the transition to the background state.
        // Use this method to pause ongoing tasks, disable timers, and invalidate graphics rendering callbacks. Games should use this method to pause the game.
    }

    func applicationDidEnterBackground(_ application: UIApplication) {
        // Use this method to release shared resources, save user data, invalidate timers, and store enough application state information to restore your application to its current state in case it is terminated later.
        // If your application supports background execution, this method is called instead of applicationWillTerminate: when the user quits.
    }

    func applicationWillEnterForeground(_ application: UIApplication) {
        // Called as part of the transition from the background to the active state; here you can undo many of the changes made on entering the background.
    }

    func applicationDidBecomeActive(_ application: UIApplication) {
        // Restart any tasks that were paused (or not yet started) while the application was inactive. If the application was previously in the background, optionally refresh the user interface.
    }

    func applicationWillTerminate(_ application: UIApplication) {
        // Called when the application is about to terminate. Save data if appropriate. See also applicationDidEnterBackground:.
    }

    func application(_ application: UIApplication,
                     configurationForConnecting connectingSceneSession: UISceneSession,
                     options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let config = UISceneConfiguration(name: "Default Configuration",
                                          sessionRole: connectingSceneSession.role)
        config.delegateClass = SceneDelegate.self
        return config
    }
}
import LocalAuthentication
import Security

class MemoryViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(BrainBio())
    }
}

@objc(BrainBio)
public class BrainBio: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "BrainBio"
    public let jsName = "BrainBio"
    public let pluginMethods = ["status","enroll","disable","read"].map { CAPPluginMethod(name: $0, returnType: CAPPluginReturnPromise) }
    private var query: [String: Any] {
        [kSecClass as String:kSecClassGenericPassword, kSecAttrService as String:"com.digitalbrain.app.unlock", kSecAttrAccount as String:"local"]
    }
    @objc func status(_ call: CAPPluginCall) {
        let ctx = LAContext()
        call.resolve(["available":ctx.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics,error:nil),"enabled":UserDefaults.standard.bool(forKey:"bioEnabled")])
    }
    @objc func disable(_ call: CAPPluginCall) {
        let result = SecItemDelete(query as CFDictionary)
        guard result == errSecSuccess || result == errSecItemNotFound else {call.reject("Unable to remove key");return}
        UserDefaults.standard.removeObject(forKey:"bioEnabled")
        call.resolve()
    }
    @objc func enroll(_ call: CAPPluginCall) {
        guard let secret = call.getString("secret")?.data(using:.utf8), let control = SecAccessControlCreateWithFlags(nil,kSecAttrAccessibleWhenPasscodeSetThisDeviceOnly,.biometryCurrentSet,nil) else {call.reject("Biometrics unavailable");return}
        let ctx = LAContext()
        ctx.evaluatePolicy(.deviceOwnerAuthenticationWithBiometrics,localizedReason:"Enable biometric unlock") { ok,_ in
            guard ok else {call.reject("Authentication cancelled");return}
            var q=self.query
            SecItemDelete(q as CFDictionary)
            q[kSecAttrAccessControl as String]=control
            q[kSecValueData as String]=secret
            guard SecItemAdd(q as CFDictionary,nil)==errSecSuccess else {call.reject("Enable a device passcode first");return}
            UserDefaults.standard.set(true,forKey:"bioEnabled")
            call.resolve()
        }
    }
    @objc func read(_ call: CAPPluginCall) {
        DispatchQueue.global().async {
            var q=self.query
            let ctx = LAContext()
            ctx.localizedReason = "Unlock Digital Brain"
            q[kSecUseAuthenticationContext as String]=ctx
            q[kSecReturnData as String]=true
            var result: CFTypeRef?
            guard SecItemCopyMatching(q as CFDictionary,&result)==errSecSuccess, let data=result as? Data, let value=String(data:data,encoding:.utf8) else {call.reject("Use your passphrase");return}
            call.resolve(["secret":value])
        }
    }
}
