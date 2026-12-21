import SwiftUI

@main struct ZadMeet: App {
    @UIApplicationDelegateAdaptor(Meet.self) var meet
    @Environment(\.scenePhase) var phase
    @State private var email = ""
    @State private var password = ""
    var body: some Scene {
        WindowGroup {
            NavigationStack {
                ScrollView {
                    VStack(spacing:20) {
                        Image(systemName:"video.fill").font(.largeTitle).foregroundColor(.mint)
                        Text("زاد ميت").font(.largeTitle.bold())
                        if !meet.binding.isEmpty || meet.status.contains("تعذر") {
                            Text(meet.status).foregroundColor(.orange)
                        }
                        if meet.binding.isEmpty {
                            TextField("البريد الإلكتروني",text:$email).keyboardType(.emailAddress).textInputAutocapitalization(.never).textContentType(.username)
                            SecureField("كلمة المرور",text:$password).textContentType(.password)
                            Button("دخول بحساب زاد المعرفة") {
                                meet.login(email,password)
                                password = ""
                            }.disabled(meet.busy || email.isEmpty || password.isEmpty)
                        } else if meet.room.isEmpty {dashboard} else {lesson}
                    }.padding().frame(maxWidth:.infinity)
                }
                .background(Color(red:0.04,green:0.11,blue:0.17).ignoresSafeArea())
                .buttonStyle(.borderedProminent).tint(.teal).controlSize(.large)
                .textFieldStyle(.roundedBorder)
            }
            .preferredColorScheme(.dark)
            .environment(\.layoutDirection,.rightToLeft)
            .onChange(of:phase) { state in
                if state == .active && meet.room.isEmpty {meet.connect()}
                if state == .background && meet.camera {meet.setCamera(false)}
            }
        }
    }
    @ViewBuilder var dashboard: some View {
        Text(meet.alerts).font(.footnote)
        HStack {
            Button("تحديث"){meet.connect()}
            Button("خروج",role:.destructive){meet.logout()}.disabled(meet.busy)
        }
        Text("حصصي").font(.title2.bold())
        if meet.rows.isEmpty {Text("لا توجد حصص لعرضها")}
        ForEach(meet.rows.indices,id:\.self) { index in
            let row = meet.rows[index]
            let start = Date(timeIntervalSince1970:((row["start"] as? NSNumber)?.doubleValue ?? 0)/1000)
            VStack(spacing:10) {
                Text(row["title"] as? String ?? "حصة").font(.headline)
                Text(row["teacher"] as? String ?? "")
                Text(start.formatted(date:.abbreviated,time:.shortened))
                Button("دخول الحصة"){if let id = row["id"] as? String {meet.open(id)}}
                    .disabled(start.timeIntervalSinceNow > 300)
            }.padding().frame(maxWidth:.infinity).background(.thinMaterial,in:RoundedRectangle(cornerRadius:18))
        }
    }
    @ViewBuilder var lesson: some View {
        if meet.live {
            HStack {
                Button(meet.mic ? "كتم":"فتح الميكروفون"){meet.toggleMic()}
                Button(meet.camera ? "إيقاف الفيديو":"فتح الكاميرا"){meet.toggleCamera()}
            }
            ForEach(meet.waiting.indices,id:\.self) { i in
                let person = meet.waiting[i]
                Button("قبول " + (person["name"] as? String ?? "الطالب")) {
                    if let uid = person["uid"] as? String {meet.send("admit",["target":uid])}
                }
            }
            ForEach(meet.tracks.keys.sorted(),id:\.self) { id in
                if let track = meet.tracks[id],meet.visible.contains(id) {
                    Video(track:track).id(ObjectIdentifier(track)).frame(height:220)
                } else {Label("الكاميرا مغلقة",systemImage:"person.crop.circle")}
            }
            if meet.teacher {Button("إنهاء للجميع",role:.destructive){meet.send("end")}}
        }
        Button("مغادرة",role:.destructive){meet.finish()}
    }
}
