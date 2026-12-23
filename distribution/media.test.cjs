const assert = require("node:assert/strict")
const { bindOfferedMedia } = require("../companion/src/lib/offeredMedia.ts")
async function run(){
  function line(kind,mid) {
    return {mid,direction:"recvonly",receiver:{track:{kind}},sender:{async replaceTrack(t){this.track=t}}}
  }
  for(const enabled of [true,false]) for(const video of [true,false]) for(const withCamera of [true,false]){
    const mic={kind:"audio",enabled}
    const cam=withCamera?{kind:"video"}:null
    const a=line("audio","0"),v=line("video","1"),unused=line("audio",null)
    const pc={getTransceivers:()=>[unused,...(video?[v]:[]),a]}
    const result=await bindOfferedMedia(pc,mic,cam)
    assert.equal(result.audio,a)
    assert.equal(a.sender.track,mic)
    assert.equal(mic.enabled,enabled)
    assert.equal(a.direction,"sendrecv")
    assert.equal(unused.sender.track,undefined)
    assert.equal(result.video,video?v:null)
    if(video){assert.equal(v.sender.track,cam);assert.equal(v.direction,"sendrecv")}
  }
  await assert.rejects(bindOfferedMedia({getTransceivers:()=>[]},{},null))
  console.log("8 audio/video negotiations and missing channel case passed")
}
run().catch(e=>{console.error(e);process.exitCode=1})
