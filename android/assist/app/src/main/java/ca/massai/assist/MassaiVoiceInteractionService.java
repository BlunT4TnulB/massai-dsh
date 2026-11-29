package ca.massai.assist;

import android.service.voice.VoiceInteractionService;

/**
 * The service that makes Massai eligible to be the phone's digital assistant.
 *
 * Android only lists an app under Settings → Default apps → Digital assistant app when it
 * declares a VoiceInteractionService, not merely an ACTION_ASSIST activity. This class is
 * intentionally empty: the session below does the work, and this service is the claim that
 * lets the system offer Massai as the replacement for Google.
 */
public class MassaiVoiceInteractionService extends VoiceInteractionService {
}
