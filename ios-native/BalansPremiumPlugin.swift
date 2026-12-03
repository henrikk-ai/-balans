import Foundation
import StoreKit
import Capacitor

@objc(BalansPremiumPlugin)
@available(iOS 15.0, *)
public class BalansPremiumPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "BalansPremiumPlugin"
    public let jsName = "BalansPremium"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "purchase", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "restore", returnType: CAPPluginReturnPromise)
    ]
    private let productId = "se.kusing.balans.premium.monthly"

    private var updatesTask: Task<Void, Never>?

    public override func load() {
        updatesTask = Task { [weak self] in
            for await result in Transaction.updates {
                guard let self = self else { return }
                guard case .verified(let transaction) = result,
                      transaction.productID == self.productId else { continue }
                await transaction.finish()
                self.notifyListeners("premiumChanged", data: [:])
            }
        }
    }

    deinit { updatesTask?.cancel() }

    private func currentTransaction() async -> Transaction? {
        for await result in Transaction.currentEntitlements {
            if case .verified(let transaction) = result,
               transaction.productID == productId,
               transaction.revocationDate == nil,
               (transaction.expirationDate ?? .distantPast) > Date() {
                return transaction
            }
        }
        return nil
    }

    private func resolve(_ call: CAPPluginCall, transaction: Transaction?) {
        guard let t = transaction else { call.resolve(["active": false]); return }
        call.resolve([
            "active": true,
            "transactionId": String(t.id),
            "originalTransactionId": String(t.originalID),
            "expiresAt": Int((t.expirationDate ?? Date()).timeIntervalSince1970 * 1000)
        ])
    }

    @objc func status(_ call: CAPPluginCall) {
        Task { resolve(call, transaction: await currentTransaction()) }
    }

    @objc func purchase(_ call: CAPPluginCall) {
        Task { @MainActor in
            do {
                guard let product = try await Product.products(for: [productId]).first else {
                    NSLog("BALANS: StoreKit hittade ingen produkt för %@", productId)
                    call.reject("Abonnemanget kunde inte hämtas från App Store just nu. Försök igen om en stund."); return
                }
                let result = try await product.purchase()
                switch result {
                case .success(let verification):
                    guard case .verified(let transaction) = verification else {
                        call.reject("Köpet kunde inte verifieras av StoreKit."); return
                    }
                    guard transaction.productID == productId,
                          transaction.revocationDate == nil,
                          (transaction.expirationDate ?? .distantPast) > Date() else {
                        call.reject("Apple returnerade inget giltigt aktivt abonnemang."); return
                    }
                    await transaction.finish()
                    resolve(call, transaction: transaction)
                case .pending: call.resolve(["active": false, "pending": true])
                case .userCancelled: call.resolve(["active": false, "cancelled": true])
                @unknown default: call.reject("Okänt köpsvar.")
                }
            } catch {
                let e = error as NSError
                NSLog("BALANS: köp misslyckades: %@", String(describing: error))
                call.reject("App Store kunde inte slutföra åtgärden. Försök igen. (Felkod \(e.code))")
            }
        }
    }

    @objc func restore(_ call: CAPPluginCall) {
        Task { @MainActor in
            do {
                try await AppStore.sync()
                resolve(call, transaction: await currentTransaction())
            } catch { let e = error as NSError; call.reject("App Store kunde inte slutföra åtgärden. Försök igen. (Felkod \(e.code))") }
        }
    }
}
