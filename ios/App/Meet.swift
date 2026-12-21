import UIKit
import PushKit
import CallKit
import AVFoundation
import WebRTC

@MainActor final class Meet: NSObject, UIApplicationDelegate, ObservableObject, @preconcurrency PKPushRegistryDelegate, @preconcurrency CXProviderDelegate {
    @Published var binding = credentials()["binding"] ?? ""
    @Published var status = "جاري الاتصال"
    @Published var alerts = "الرنين غير مفعّل"
    @Published var rows = [JSON]()
    @Published var waiting = [JSON]()
    @Published var room = ""
    @Published var live = false
    @Published var mic = false
    @Published var camera = false
    @Published var tracks = [String:RTCVideoTrack]()
    @Published var visible = Set<String>()
    @Published var teacher = false
    @Published var busy = false
    private var device = ""
    private var media = Media()
    private var ws: URLSessionWebSocketTask?
    private var ping: Timer?
    private var request = UUID()
    private var muted = false
    private var videoOff = false
    private var call: UUID?
    private var incoming = ""
    private let registry = PKPushRegistry(queue:.main)
    private let provider: CXProvider = {
        let config = CXProviderConfiguration()
        config.supportsVideo = true
        config.maximumCallGroups = 1
        config.maximumCallsPerCallGroup = 1
        config.supportedHandleTypes = [.generic]
        config.includesCallsInRecents = false
        return CXProvider(configuration:config)
    }()
    func application(_ application:UIApplication,didFinishLaunchingWithOptions options:[UIApplication.LaunchOptionsKey:Any]? = nil) -> Bool {
        RTCInitializeSSL()
        provider.setDelegate(self,queue:.main)
        media.send = { [weak self] id,data in self?.send("signal",["target":id,"data":data]) }
        media.received = { [weak self] id,track in self?.tracks[id] = track }
        media.failure = { [weak self] in self?.status = "تعذر توصيل الوسائط. جرّب شبكة أخرى." }
        media.audio.isEnabled = false
        media.video.isEnabled = false
        registry.delegate = self
        registry.desiredPushTypes = [.voIP]
        return true
    }
    func login(_ email:String,_ password:String) {
        guard !busy else {return}
        busy = true
        Task {
            defer {busy = false}
            do {
                let reply = try await post("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key="+firebaseClient,["email":email.trimmingCharacters(in:.whitespaces),"password":password,"returnSecureToken":true])
                guard let refresh = reply["refreshToken"] as? String else {throw URLError(.badServerResponse)}
                let key = UUID().uuidString
                try save(["refresh":refresh,"binding":key])
                binding = key
                connect()
            } catch {status = "تعذر الدخول. راجع البريد وكلمة المرور والاتصال."}
        }
    }
    func logout() {
        guard !busy else {return}
        busy = true
        Task {
            if !device.isEmpty,let token = try? await freshToken(binding) {
                _ = try? await post("/ios-device",["token":device,"binding":binding,"remove":true],token)
            }
            finish()
            close()
            try? save([:])
            rows = []; binding = ""; busy = false; status = ""; alerts = "الرنين غير مفعّل"
        }
    }
    func register(_ key:String,_ token:String) async {
        guard !device.isEmpty,key == binding,!key.isEmpty else {return}
        #if DEBUG
        let sandbox = true
        #else
        let sandbox = false
        #endif
        let answer = try? await post("/ios-device",["binding":key,"token":device,"sandbox":sandbox],token)
        if key == binding {alerts = answer?["ok"] as? Bool == true ? "تم تسجيل الجهاز للمكالمات" : "لم يتصل الجهاز بخدمة رنين Apple"}
    }
    func pushRegistry(_ registry:PKPushRegistry,didUpdate credentials:PKPushCredentials,for type:PKPushType) {
        device = credentials.token.map{String(format:"%02x",$0)}.joined()
        let key = binding
        Task {if !key.isEmpty,let token = try? await freshToken(key) {await register(key,token)}}
    }
    func pushRegistry(_ registry:PKPushRegistry,didInvalidatePushTokenFor type:PKPushType) {
        let old = device,key = binding
        device = ""; alerts = "الرنين غير مفعّل"
        Task {if let token = try? await freshToken(key) {_ = try? await post("/ios-device",["binding":key,"token":old,"remove":true],token)}}
    }
    func pushRegistry(_ registry:PKPushRegistry,didReceiveIncomingPushWith payload:PKPushPayload,for type:PKPushType,completion:@escaping ()->Void) {
        let data = payload.dictionaryPayload
        let id = UUID(uuidString:data["uuid"] as? String ?? "") ?? UUID()
        let update = CXCallUpdate()
        update.remoteHandle = CXHandle(type:.generic,value:"زاد ميت")
        update.localizedCallerName = "مكالمة حصة • زاد ميت"
        update.supportsHolding = false
        update.supportsGrouping = false
        update.supportsUngrouping = false
        update.supportsDTMF = false
        provider.reportNewIncomingCall(with:id,update:update) { [weak self] error in
            DispatchQueue.main.async {
                defer {completion()}
                guard let self,error == nil else {return}
                let seconds = ((data["until"] as? NSNumber)?.doubleValue ?? 0)/1000 - Date().timeIntervalSince1970
                guard self.call == nil,self.room.isEmpty,!self.binding.isEmpty,
                      data["binding"] as? String == self.binding,seconds > 0,
                      let room = data["room"] as? String,!room.isEmpty else {
                    self.provider.reportCall(with:id,endedAt:Date(),reason:.remoteEnded);return
                }
                self.call = id
                self.incoming = room
                if self.ws == nil {self.connect()} else {self.send("list")}
                DispatchQueue.main.asyncAfter(deadline:.now()+min(45,seconds)) { [weak self] in
                    if self?.call == id,self?.room.isEmpty == true {self?.finish(.unanswered)}
                }
            }
        }
    }
    func providerDidReset(_ provider:CXProvider) {call = nil;finish()}
    func provider(_ provider:CXProvider,perform action:CXAnswerCallAction) {
        guard call == action.callUUID,!incoming.isEmpty else {action.fail();return}
        do {
            try setupAudio(false)
            room = incoming
            connect()
            action.fulfill()
        } catch {action.fail();finish(.failed)}
    }
    func provider(_ provider:CXProvider,perform action:CXEndCallAction) {
        if action.callUUID == call {call = nil;finish()}
        action.fulfill()
    }
    func provider(_ provider:CXProvider,perform action:CXSetMutedCallAction) {
        guard action.callUUID == call,live,!muted,AVAudioSession.sharedInstance().recordPermission == .granted else {action.fail();return}
        setMic(!action.isMuted);action.fulfill()
    }
    func provider(_ provider:CXProvider,didActivate audioSession:AVAudioSession) {
        let rtc = RTCAudioSession.sharedInstance()
        rtc.audioSessionDidActivate(audioSession)
        rtc.isAudioEnabled = true
    }
    func provider(_ provider:CXProvider,didDeactivate audioSession:AVAudioSession) {
        RTCAudioSession.sharedInstance().audioSessionDidDeactivate(audioSession)
    }
    func setupAudio(_ manual:Bool) throws {
        let session = AVAudioSession.sharedInstance()
        try session.setCategory(.playAndRecord,mode:.voiceChat,options:[.allowBluetooth,.defaultToSpeaker])
        let rtc = RTCAudioSession.sharedInstance()
        rtc.useManualAudio = true
        if manual {try session.setActive(true)}
        rtc.isAudioEnabled = manual
    }
    func setMic(_ on:Bool) {
        mic = on && live && !muted
        media.audio.isEnabled = mic
    }
    func toggleMic() {
        if mic {setMic(false);return}
        if muted {status = "المعلم أغلق الميكروفون";return}
        let id = room
        AVAudioSession.sharedInstance().requestRecordPermission { ok in
            DispatchQueue.main.async {if self.room == id {self.setMic(ok);if !ok {self.status = "اسمح بالميكروفون من الإعدادات"}}}
        }
    }
    func setCamera(_ on:Bool) {
        camera = on && live && !videoOff
        media.capture(camera)
        if live {send("visual",["value":camera ? "camera":"off"])}
    }
    func toggleCamera() {
        if camera {setCamera(false);return}
        if videoOff {status = "المعلم أغلق الكاميرا";return}
        let id = room
        Task {let ok = await AVCaptureDevice.requestAccess(for:.video)
            if room == id && live {setCamera(ok);if !ok {status = "اسمح بالكاميرا من الإعدادات"}}
        }
    }
    func close() {
        request = UUID()
        ping?.invalidate()
        ws?.cancel(with:.goingAway,reason:nil)
        ws = nil
    }
    func connect() {
        guard !binding.isEmpty else {return}
        close()
        let attempt = request,key = binding
        status = "جاري الاتصال"
        Task {
            do {
                let token = try await freshToken(key)
                let data = try await post("/ticket",[:],token)
                guard attempt == request,let ticket = data["ticket"] as? String else {return}
                var r = URLRequest(url:URL(string:"wss://"+host+"/ws")!)
                r.setValue(origin,forHTTPHeaderField:"Origin")
                r.setValue(ticket,forHTTPHeaderField:"Sec-WebSocket-Protocol")
                let socket = URLSession.shared.webSocketTask(with:r)
                socket.maximumMessageSize = 8*1024*1024
                ws = socket
                socket.resume()
                ping = Timer.scheduledTimer(withTimeInterval:12,repeats:true) { [weak self] _ in
                    Task { @MainActor in self?.send("ping") }
                }
                if !room.isEmpty {join()}
                Task {await register(key,token)}
                while request == attempt {
                    let msg = try await socket.receive()
                    guard attempt == request else {return}
                    if case let .string(line) = msg,let item = try JSONSerialization.jsonObject(with:Data(line.utf8)) as? JSON {handle(item)}
                }
            } catch {
                guard request == attempt else {return}
                close()
                finish(.failed)
                status = "تعذر الاتصال. تأكد من الشبكة وتفعيل حسابك ثم أعد المحاولة."
            }
        }
    }
    func send(_ op:String,_ extra:JSON = [:]) {
        var object = extra
        object["op"] = op
        if !room.isEmpty {object["id"] = room}
        guard let data = try? JSONSerialization.data(withJSONObject:object) else {return}
        ws?.send(.string(String(decoding:data,as:UTF8.self))) { _ in }
    }
    func open(_ id:String) {
        guard call == nil,room.isEmpty else {return}
        do {try setupAudio(true)} catch {status = "تعذر تشغيل الصوت";return}
        room = id
        if ws == nil {connect()} else {join()}
    }
    private func join() {
        status = "جاري دخول الحصة"
        send("join",["visual":true,"consent":false,"multiDevice":true,"deviceKey":binding])
    }
    func finish(_ reason:CXCallEndedReason = .remoteEnded) {
        if let call {provider.reportCall(with:call,endedAt:Date(),reason:reason)}
        call = nil; incoming = ""
        if !room.isEmpty {
            if ws == nil {request = UUID()}
            send("leave")
            live = false
            setMic(false)
            if camera {setCamera(false)}
            media.sync([],"")
            RTCAudioSession.sharedInstance().isAudioEnabled = false
            try? AVAudioSession.sharedInstance().setActive(false,options:.notifyOthersOnDeactivation)
        }
        room = ""; waiting = []; visible = []; status = "انتهى الاتصال"
    }
    func handle(_ d:JSON) {
        let type = d["type"] as? String ?? ""
        if type == "list" {
            teacher = d["role"] as? String != "student"
            rows = (d["rows"] as? [JSON] ?? []).filter { ($0["ended"] as? NSNumber)?.boolValue != true && (($0["end"] as? NSNumber)?.doubleValue ?? 0) > Date().timeIntervalSince1970*1000 }
            if room.isEmpty {status = "متصل"}
            if let call,room.isEmpty,!rows.contains(where:{$0["id"] as? String == incoming}) {
                provider.reportCall(with:call,endedAt:Date(),reason:.remoteEnded)
                self.call = nil
                incoming = ""
            }
            return
        }
        if type == "error" {
            if !live && !room.isEmpty {finish(.failed)}
            status = d["message"] as? String ?? "تعذر إتمام الطلب";return
        }
        guard !room.isEmpty,d["id"] as? String == room else {return}
        switch type {
        case "waiting": status = "في انتظار موافقة المعلم"
        case "left": finish();status = d["why"] as? String ?? "انتهت الحصة"
        case "signal":
            if let id = d["from"] as? String,let data = d["data"] as? JSON {media.signal(id,data)}
        case "visual":
            if let id = d["uid"] as? String {
                if d["value"] as? String == "off" {visible.remove(id)} else {visible.insert(id)}
            }
        case "room":
            guard let me = d["selfId"] as? String,let members = d["members"] as? [JSON] else {return}
            live = true
            waiting = d["waiting"] as? [JSON] ?? []
            status = "داخل الحصة • \(members.count) مشارك"
            let own = members.first{$0["uid"] as? String == me}
            muted = own?["muted"] as? Bool == true
            videoOff = own?["videoOff"] as? Bool == true
            if muted {setMic(false)}
            if videoOff && camera {setCamera(false)}
            visible = Set(members.filter{$0["visual"] as? String != "off"}.compactMap{$0["uid"] as? String})
            media.sync(Set(members.compactMap{$0["uid"] as? String}).subtracting([me]),me)
        default: break
        }
    }
}
