import React, {useEffect, useState} from 'react';
import {AbsoluteFill, Audio, continueRender, delayRender} from 'remotion';
import {fontsReady} from './lib/fonts';
import {Background, LightStreaks} from './components/Background';
import {Skyline} from './components/Skyline';
import {NeonSigns, AUDIO_SRC} from './components/NeonSigns';
import {Particles} from './components/Particles';
import {Lyrics} from './components/Lyrics';
import {StutterGrid} from './components/StutterGrid';
import {Outro} from './components/Outro';
import {Camera, PreDropBlack} from './components/Camera';
import {Grain, Scanlines, Vignette} from './components/Grain';
import {BeatGrid} from './components/BeatGrid';

export type VideoProps = {width: number; height: number; artist: string; debug: boolean};

/** Text is measured only after every font is loaded (ligature-correct widths). */
const FontGate: React.FC<{children: React.ReactNode}> = ({children}) => {
	const [handle] = useState(() => delayRender('fonts'));
	const [ready, setReady] = useState(false);
	useEffect(() => {
		fontsReady.then(() => { setReady(true); continueRender(handle); });
	}, [handle]);
	return ready ? <>{children}</> : null;
};

export const LaylVideo: React.FC<VideoProps> = ({artist, debug}) => (
	<AbsoluteFill style={{background: '#07091A', overflow: 'hidden'}}>
		<Audio src={AUDIO_SRC} />
		<FontGate>
			<Camera>
				<Background />
				<Skyline layer={0} />
				<Skyline layer={1} />
				<NeonSigns />
				<Particles />
				<Skyline layer={2} />
				<LightStreaks />
				<Lyrics />
				<StutterGrid />
				<Outro artist={artist} />
			</Camera>
			<Scanlines />
			<Vignette />
			<Grain />
			<PreDropBlack />
			{debug ? <BeatGrid /> : null}
		</FontGate>
	</AbsoluteFill>
);
