import { Config } from '@remotion/cli/config';

Config.setVideoImageFormat('jpeg');
Config.setJpegQuality(95);
Config.setCodec('h264');
Config.setCrf(16);
Config.setPixelFormat('yuv420p');

// Single tab + software GL: parallel tabs in headless Chromium intermittently corrupt raster tiles.
Config.setConcurrency(1);
Config.setChromiumOpenGlRenderer("swiftshader");
Config.setOverwriteOutput(true);
