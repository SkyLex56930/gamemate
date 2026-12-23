// Answer on the remote offer's media sections. A transceiver allocated before
// setRemoteDescription can remain unassociated and silently drop the microphone.
export async function bindOfferedMedia(
  peer: RTCPeerConnection, microphone: MediaStreamTrack | null, camera: MediaStreamTrack | null
) {
  const offered = peer.getTransceivers().filter(t => t.mid !== null);
  const audio = offered.find(t => t.receiver.track.kind === "audio") ?? null;
  const video = offered.find(t => t.receiver.track.kind === "video") ?? null;
  if (!audio || !microphone) throw new Error("Missing audio channel");
  await audio.sender.replaceTrack(microphone);
  audio.direction = "sendrecv";
  if (video) {
    await video.sender.replaceTrack(camera);
    video.direction = "sendrecv";
  }
  return { audio, video };
}
