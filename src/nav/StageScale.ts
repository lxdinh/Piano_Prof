// Piano Professor — how much <Stage> is magnifying the screen right now.
//
// Touch positions arrive in screen units while layouts are in canvas units, so
// anything that maps a finger to a position (the piano keys) needs this number.
import { createContext, useContext } from 'react';

export const StageScaleContext = createContext(1);
export const useStageScale = () => useContext(StageScaleContext);
