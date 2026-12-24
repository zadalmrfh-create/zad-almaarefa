import SwiftUI
import WebRTC
import AVFoundation

struct Video: UIViewRepresentable {
    let track: RTCVideoTrack
    func makeUIView(context:Context) -> RTCMTLVideoView {
        let view = RTCMTLVideoView(frame:.zero)
        view.videoContentMode = .scaleAspectFit
        track.add(view)
        return view
    }
    func updateUIView(_ view:RTCMTLVideoView,context:Context) {}
}

final class Media: NSObject, RTCPeerConnectionDelegate {
    private lazy var factory = RTCPeerConnectionFactory(encoderFactory:RTCDefaultVideoEncoderFactory(),decoderFactory:RTCDefaultVideoDecoderFactory())
    lazy var audio = factory.audioTrack(withTrackId:"mic")
    private lazy var source = factory.videoSource()
    lazy var video = factory.videoTrack(with:source,trackId:"camera")
    private lazy var camera = RTCCameraVideoCapturer(delegate:source)
    private var peers = [String:RTCPeerConnection]()
    private var pending = [String:[RTCIceCandidate]]()
    var send: (String,JSON)->Void = {_,_ in}
    var received: (String,RTCVideoTrack?)->Void = {_,_ in}
    var failure: ()->Void = {}
    func capture(_ on:Bool) {
        video.isEnabled = on
        if !on {camera.stopCapture(); return}
        guard let device = RTCCameraVideoCapturer.captureDevices().first(where:{$0.position == .front}),
              let format = RTCCameraVideoCapturer.supportedFormats(for:device).min(by:{
                  abs(CMVideoFormatDescriptionGetDimensions($0.formatDescription).width-640) <
                  abs(CMVideoFormatDescriptionGetDimensions($1.formatDescription).width-640)
              }) else {failure();return}
        camera.startCapture(with:device,format:format,fps:24) { [weak self] error in
            if error != nil { DispatchQueue.main.async { self?.failure() } }
        }
    }
    func sync(_ ids:Set<String>,_ me:String) {
        for id in Set(peers.keys).subtracting(ids) {
            peers.removeValue(forKey:id)?.close()
            pending[id] = nil
            received(id,nil)
        }
        for id in ids where peers[id] == nil {
            let config = RTCConfiguration()
            config.sdpSemantics = .unifiedPlan
            config.iceServers = [RTCIceServer(urlStrings:["stun:stun.cloudflare.com:3478"])]
            guard let pc = factory.peerConnection(with:config,constraints:constraints,delegate:self) else {failure();continue}
            peers[id] = pc
            pc.add(audio,streamIds:["zad"])
            pc.add(video,streamIds:["zad"])
            if me < id {describe(id,pc,true)}
        }
    }
    private let constraints = RTCMediaConstraints(mandatoryConstraints:nil,optionalConstraints:nil)
    private func describe(_ id:String,_ pc:RTCPeerConnection,_ offer:Bool) {
        let done: (RTCSessionDescription?,Error?) -> Void = { [weak self] sdp,_ in
            guard let sdp else {DispatchQueue.main.async {self?.failure()};return}
            pc.setLocalDescription(sdp) { error in
                DispatchQueue.main.async {
                    guard let self, self.peers[id] === pc else {return}
                    if error != nil {self.failure();return}
                    self.send(id,["type":offer ? "offer":"answer","sdp":sdp.sdp])
                }
            }
        }
        if offer {pc.offer(for:constraints,completionHandler:done)}
        else {pc.answer(for:constraints,completionHandler:done)}
    }
    func signal(_ id:String,_ data:JSON) {
        guard let pc = peers[id] else {return}
        if let sdp = data["sdp"] as? String {
            let offer = data["type"] as? String == "offer"
            pc.setRemoteDescription(RTCSessionDescription(type:offer ? .offer:.answer,sdp:sdp)) { [weak self] error in
                DispatchQueue.main.async {
                    guard let self,self.peers[id] === pc else {return}
                    if error != nil {self.failure();return}
                    for ice in self.pending.removeValue(forKey:id) ?? [] {pc.add(ice){_ in}}
                    if offer {self.describe(id,pc,false)}
                    for receiver in pc.receivers {
                        if let video = receiver.track as? RTCVideoTrack {self.received(id,video)}
                    }
                }
            }
        } else if let raw = data["candidate"] as? String {
            let ice = RTCIceCandidate(sdp:raw,sdpMLineIndex:(data["sdpMLineIndex"] as? NSNumber)?.int32Value ?? 0,sdpMid:data["sdpMid"] as? String)
            if pc.remoteDescription == nil {pending[id,default:[]].append(ice)}
            else {pc.add(ice){_ in}}
        }
    }
    func peerConnection(_ pc:RTCPeerConnection,didGenerate c:RTCIceCandidate) {
        DispatchQueue.main.async { [weak self] in
            guard let self,let id = self.peers.first(where:{$0.value === pc})?.key else {return}
            self.send(id,["candidate":c.sdp,"sdpMid":c.sdpMid ?? "0","sdpMLineIndex":c.sdpMLineIndex])
        }
    }
    func peerConnection(_ pc:RTCPeerConnection,didChange state:RTCIceConnectionState) {
        if state == .failed {DispatchQueue.main.async { [weak self] in self?.failure() }}
    }
    func peerConnection(_ pc:RTCPeerConnection,didChange state:RTCSignalingState) {}
    func peerConnection(_ pc:RTCPeerConnection,didChange state:RTCIceGatheringState) {}
    func peerConnection(_ pc:RTCPeerConnection,didAdd stream:RTCMediaStream) {}
    func peerConnection(_ pc:RTCPeerConnection,didRemove stream:RTCMediaStream) {}
    func peerConnectionShouldNegotiate(_ pc:RTCPeerConnection) {}
    func peerConnection(_ pc:RTCPeerConnection,didRemove candidates:[RTCIceCandidate]) {}
    func peerConnection(_ pc:RTCPeerConnection,didOpen dataChannel:RTCDataChannel) {}
}
