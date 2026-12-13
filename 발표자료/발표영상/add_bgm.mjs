// v2 시연 영상에 BGM을 얹는다. 말소리가 나오면 음악을 줄이고, 릴스 구간에서는 끈다.
// 실행: node 발표자료/발표영상/add_bgm.mjs [음악 파일] [출력 파일]
// 음악 파일을 안 주면 bgm 폴더, 그다음 내려받기 폴더에서 찾는다.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const VIDEO = ['v3', 'v2'].map(v => path.join(HERE, `시연/소성공인_시연영상_${v}.mp4`)).find(f => fs.existsSync(f));
const REEL = [86.43, 101.43];   // make_demo_v2.mjs 가 알려 주는 릴스 구간(초)

const find = (dir, name) => fs.existsSync(dir)
  ? fs.readdirSync(dir).filter(f => /\.(mp3|wav|m4a)$/i.test(f) && name.test(f)).map(f => path.join(dir, f))[0]
  : undefined;
const music = process.argv[2] || find(path.join(HERE, 'bgm'), /./) || find(path.join(os.homedir(), 'Downloads'), /wavecont|inspiring|207609/i);
if (!music) { console.error('음악 파일이 없습니다. 발표자료/발표영상/bgm 폴더에 mp3를 넣어 주세요.'); process.exit(1); }
const out = process.argv[3] || VIDEO.replace('.mp4', '_BGM.mp4');
const total = +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', VIDEO]).toString();

// 음량 조절(dB): VOICE_DB = AI 내레이션만, MASTER_DB = 전체. 예) VOICE_DB=-5 MASTER_DB=3
// 내레이션과 릴스는 시간이 겹치지 않아, 릴스 구간 밖의 소리가 곧 내레이션이다
const VOICE_DB = +(process.env.VOICE_DB || 0), MASTER_DB = +(process.env.MASTER_DB || 0);
const graph = [
  '[0:a]aresample=48000,aformat=channel_layouts=stereo,asplit=2[raw][key]',
  `[raw]volume=eval=frame:volume='if(between(t,${REEL[0]},${REEL[1]}),1,${(10 ** (VOICE_DB / 20)).toFixed(4)})'[voice]`,
  `[1:a]atrim=0:${total},asetpts=PTS-STARTPTS,loudnorm=I=-23:TP=-3:LRA=11,aresample=48000,aformat=channel_layouts=stereo,` +
  `volume=eval=frame:volume='clip(max((${REEL[0]}-t)/0.8,(t-${REEL[1]})/0.8),0,1)*(1+0.6*clip((3.2-t)/0.8,0,1))',` +
  `afade=t=in:d=0.3,afade=t=out:st=${(total - 2.5).toFixed(2)}:d=2.5[music]`,
  '[music][key]sidechaincompress=threshold=0.025:ratio=5:attack=40:release=500[duck]',
  `[voice][duck]amix=inputs=2:duration=first:normalize=0,volume=${MASTER_DB}dB,alimiter=limit=${MASTER_DB ? 0.94 : 0.85}:level=false[a]`,
].join(';');

execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', VIDEO, '-stream_loop', '-1', '-i', music, '-filter_complex', graph,
  '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-t', String(total), '-movflags', '+faststart', out], { stdio: 'inherit' });
console.log('음악', music);
console.log('완료', out);
