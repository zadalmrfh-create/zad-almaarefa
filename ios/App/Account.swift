import Foundation
import Security

typealias JSON = [String:Any]
let origin = "https://zadalmrfh-create.github.io"
let host = "zad-meet.maleksameh121.workers.dev"
let vault: JSON = [kSecClass as String:kSecClassGenericPassword,
                   kSecAttrService as String:"com.zadalmarefa.meet.ios",
                   kSecAttrAccount as String:"session"]
func credentials() -> [String:String] {
    var query = vault
    query[kSecReturnData as String] = true
    var result: CFTypeRef?
    guard SecItemCopyMatching(query as CFDictionary,&result) == errSecSuccess,
          let data = result as? Data else { return [:] }
    return (try? JSONDecoder().decode([String:String].self,from:data)) ?? [:]
}
func save(_ info: [String:String]) throws {
    if info.isEmpty { SecItemDelete(vault as CFDictionary); return }
    let attrs: JSON = [kSecValueData as String:try JSONEncoder().encode(info),
                       kSecAttrAccessible as String:kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly]
    var status = SecItemUpdate(vault as CFDictionary,attrs as CFDictionary)
    if status == errSecItemNotFound {
        status = SecItemAdd(vault.merging(attrs){$1} as CFDictionary,nil)
    }
    if status != errSecSuccess { throw URLError(.cannotCreateFile) }
}
func post(_ path:String,_ body:JSON,_ token:String? = nil) async throws -> JSON {
    let local = path.hasPrefix("/")
    var r = URLRequest(url:URL(string:local ? "https://"+host+path : path)!)
    r.httpMethod = "POST"
    r.timeoutInterval = 12
    if local { r.setValue(origin,forHTTPHeaderField:"Origin") }
    if let token { r.setValue("Bearer "+token,forHTTPHeaderField:"Authorization") }
    if path.hasPrefix("https://securetoken.googleapis.com/") {
        var query = URLComponents()
        query.queryItems = body.map {URLQueryItem(name:$0.key,value:$0.value as? String)}
        r.httpBody = query.percentEncodedQuery?.replacingOccurrences(of:"+",with:"%2B").data(using:.utf8)
        r.setValue("application/x-www-form-urlencoded",forHTTPHeaderField:"Content-Type")
    } else {
        r.httpBody = try JSONSerialization.data(withJSONObject:body)
        r.setValue("application/json",forHTTPHeaderField:"Content-Type")
    }
    let (data,res) = try await URLSession.shared.data(for:r)
    guard (res as? HTTPURLResponse)?.statusCode == 200,
          let object = try JSONSerialization.jsonObject(with:data) as? JSON else {throw URLError(.badServerResponse)}
    return object
}
@MainActor func freshToken(_ binding:String) async throws -> String {
    let info = credentials()
    guard info["binding"] == binding, let refresh = info["refresh"] else {throw URLError(.userAuthenticationRequired)}
    let data = try await post("https://securetoken.googleapis.com/v1/token?key="+firebaseClient,
                              ["grant_type":"refresh_token","refresh_token":refresh])
    guard credentials()["binding"] == binding, let token = data["id_token"] as? String else {throw URLError(.cancelled)}
    if let next = data["refresh_token"] as? String {try save(["refresh":next,"binding":binding])}
    return token
}
