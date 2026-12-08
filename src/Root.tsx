import React from 'react';
import {Composition} from 'remotion';
import {LaylVideo, VideoProps} from './Video';
import {DURATION_FRAMES, FPS} from './lib/audio';

const defaults: VideoProps = {width: 1080, height: 1920, artist: 'ARTIST NAME', debug: false};

/** ONE composition; {width,height} props pick the format so 9:16 and 16:9 share the same timeline. */
export const Root: React.FC = () => (
	<>
		<Composition id="LaylWSahar" component={LaylVideo} durationInFrames={DURATION_FRAMES} fps={FPS} width={1080} height={1920}
			defaultProps={defaults} calculateMetadata={({props}) => ({width: props.width, height: props.height})} />
		{/* Sync test page: same video with the beat-grid overlay */}
		<Composition id="BeatGridTest" component={LaylVideo} durationInFrames={DURATION_FRAMES} fps={FPS} width={1080} height={1920}
			defaultProps={{...defaults, debug: true}} calculateMetadata={({props}) => ({width: props.width, height: props.height})} />
	</>
);
