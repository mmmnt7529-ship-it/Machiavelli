import React, {useEffect, useState} from 'react';
import {AbsoluteFill, Audio, continueRender, delayRender} from 'remotion';
import {fontsReady} from './lib/fonts';
import {Background, LightStreaks} from './components/Background';
import {Skyline} from './components/Skyline';
import {NeonSigns, AUDIO_SRC} from './components/NeonSigns';
import {Particles} from './components/Particles';
import {Emblem} from './components/Emblem';
import {Camera, PreDropBlack} from './components/Camera';
import {Grain, Scanlines, Vignette} from './components/Grain';
import {BeatGrid} from './components/BeatGrid';

export type VideoProps = {width: number; height: number; debug: boolean};

/** Fonts (Handjet for the debug overlay) are ready before the first frame. */
const FontGate: React.FC<{children: React.ReactNode}> = ({children}) => {
	const [handle] = useState(() => delayRender('fonts'));
	const [ready, setReady] = useState(false);
	useEffect(() => {
		fontsReady.then(() => { setReady(true); continueRender(handle); });
	}, [handle]);
	return ready ? <>{children}</> : null;
};

export const LaylVideo: React.FC<VideoProps> = ({debug}) => (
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
				<Emblem />
			</Camera>
			<Scanlines />
			<Vignette />
			<Grain />
			<PreDropBlack />
			{debug ? <BeatGrid /> : null}
		</FontGate>
	</AbsoluteFill>
);
