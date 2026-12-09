import {tests,wordingTests,shortTests} from './h6g3g6-bt-gps-sim23d3-core.mjs';
import {voiceTests,wordingVoiceTests,confirmationQueueTests,gearQueueTests} from './h6g3g6-bt-gps-sim23d3-voice.mjs';
import {feedbackTests} from './h6g3g6-bt-gps-sim23d3-feedback.mjs';
import {experimentTests} from './h6g3g6-bt-gps-sim23d3-experiment.mjs';
import {recoveryTests,interactiveRecoveryTests} from './h6g3g6-bt-gps-sim23d3-recovery.mjs';
import {gearTests,gearScenarioTests} from './h6g3g6-bt-gps-sim23d3-gear.mjs';
import {tests as rangeTests} from './h6g3g6-bt-gps-sim23d3-range.mjs';
export const legacy=()=>[tests,voiceTests,wordingTests,wordingVoiceTests,shortTests,feedbackTests,experimentTests,recoveryTests,confirmationQueueTests,interactiveRecoveryTests,gearTests,gearQueueTests,gearScenarioTests].flatMap(f=>f());
export {rangeTests};
