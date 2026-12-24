package com.pulsechat.app;

import android.app.Activity;
import android.os.CancellationSignal;
import android.util.Base64;
import androidx.annotation.NonNull;
import androidx.core.content.ContextCompat;
import androidx.credentials.ClearCredentialStateRequest;
import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.CustomCredential;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.ClearCredentialException;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import androidx.credentials.exceptions.GetCredentialException;
import androidx.credentials.exceptions.NoCredentialException;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;
import com.google.android.libraries.identity.googleid.GoogleIdTokenParsingException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;

/**
 * Native Android Google Sign-In bridge backed by Android Jetpack Credential Manager.
 *
 * Returns a Google OAuth ID token together with the matching raw nonce so the web layer
 * can authenticate with Firebase Auth via OAuthProvider("google.com").credential({ idToken, rawNonce }).
 */
@CapacitorPlugin(name = "PulseChatGoogleAuth")
public class PulseChatGoogleAuthPlugin extends Plugin {

    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    private String resolveWebClientId(PluginCall call) {
        Activity activity = getActivity();
        if (activity != null) {
            int resId = activity.getResources().getIdentifier(
                "default_web_client_id",
                "string",
                activity.getPackageName()
            );
            if (resId != 0) {
                String fromGoogleServices = activity.getString(resId);
                if (isValidGoogleClientId(fromGoogleServices)) {
                    return fromGoogleServices.trim();
                }
            }
        }
        String fromCall = call.getString("serverClientId", "");
        if (isValidGoogleClientId(fromCall)) {
            return fromCall.trim();
        }
        return null;
    }

    private static boolean isValidGoogleClientId(String candidate) {
        if (candidate == null) return false;
        String trimmed = candidate.trim();
        return !trimmed.isEmpty() && trimmed.endsWith(".apps.googleusercontent.com");
    }

    private static String createRawNonce() {
        byte[] bytes = new byte[32];
        SECURE_RANDOM.nextBytes(bytes);
        return Base64.encodeToString(bytes, Base64.URL_SAFE | Base64.NO_PADDING | Base64.NO_WRAP);
    }

    private static String sha256Hex(String input) throws NoSuchAlgorithmException {
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        byte[] hash = digest.digest(input.getBytes(StandardCharsets.UTF_8));
        StringBuilder hex = new StringBuilder(hash.length * 2);
        for (byte b : hash) {
            hex.append(String.format("%02x", b & 0xff));
        }
        return hex.toString();
    }

    @PluginMethod
    public void signIn(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null || activity.isFinishing()) {
            call.reject("Android activity is not available for Google Sign-In.", "GOOGLE_AUTH_FAILED");
            return;
        }

        String serverClientId = resolveWebClientId(call);
        if (serverClientId == null) {
            call.reject(
                "Missing Web OAuth Client ID. Add android/app/google-services.json or ensure firebase-applet-config.json contains oAuthClientId.",
                "GOOGLE_AUTH_CONFIG_ERROR"
            );
            return;
        }

        final String rawNonce;
        final String hashedNonce;
        try {
            rawNonce = createRawNonce();
            hashedNonce = sha256Hex(rawNonce);
        } catch (NoSuchAlgorithmException e) {
            call.reject("SHA-256 is unavailable on this device.", "GOOGLE_AUTH_FAILED", e);
            return;
        }

        GetSignInWithGoogleOption googleOption = new GetSignInWithGoogleOption.Builder(serverClientId)
            .setNonce(hashedNonce)
            .build();

        GetCredentialRequest request = new GetCredentialRequest.Builder()
            .addCredentialOption(googleOption)
            .build();

        CredentialManager credentialManager = CredentialManager.create(activity);
        CancellationSignal cancellationSignal = new CancellationSignal();

        activity.runOnUiThread(() ->
            credentialManager.getCredentialAsync(
                activity,
                request,
                cancellationSignal,
                ContextCompat.getMainExecutor(activity),
                new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                    @Override
                    public void onResult(GetCredentialResponse response) {
                        Credential credential = response.getCredential();
                        if (!(credential instanceof CustomCredential)) {
                            call.reject(
                                "Unexpected credential type returned by Android Credential Manager.",
                                "GOOGLE_AUTH_FAILED"
                            );
                            return;
                        }

                        CustomCredential customCredential = (CustomCredential) credential;
                        if (!GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(customCredential.getType())) {
                            call.reject(
                                "Unsupported credential type returned by Android Credential Manager.",
                                "GOOGLE_AUTH_FAILED"
                            );
                            return;
                        }

                        try {
                            GoogleIdTokenCredential googleCredential = GoogleIdTokenCredential.createFrom(
                                customCredential.getData()
                            );
                            String idToken = googleCredential.getIdToken();
                            if (idToken == null || idToken.trim().isEmpty()) {
                                call.reject("Google Sign-In did not return an ID token.", "GOOGLE_AUTH_FAILED");
                                return;
                            }

                            JSObject result = new JSObject();
                            result.put("idToken", idToken);
                            result.put("rawNonce", rawNonce);
                            result.put("email", googleCredential.getId());
                            if (googleCredential.getDisplayName() != null) {
                                result.put("displayName", googleCredential.getDisplayName());
                            }
                            if (googleCredential.getProfilePictureUri() != null) {
                                result.put("photoUrl", googleCredential.getProfilePictureUri().toString());
                            }
                            call.resolve(result);
                        } catch (GoogleIdTokenParsingException e) {
                            call.reject(
                                "Could not parse the Google ID token credential.",
                                "GOOGLE_AUTH_FAILED",
                                e
                            );
                        }
                    }

                    @Override
                    public void onError(@NonNull GetCredentialException e) {
                        if (e instanceof GetCredentialCancellationException) {
                            call.reject("Google Sign-In was cancelled.", "GOOGLE_AUTH_CANCELLED");
                            return;
                        }
                        if (e instanceof NoCredentialException) {
                            call.reject(
                                "No Google credential is available. Confirm a Google account exists on this device and that com.pulsechat.app with your APK SHA-1 fingerprint is registered in Firebase Console.",
                                "GOOGLE_AUTH_NO_CREDENTIAL"
                            );
                            return;
                        }

                        String message = e.getMessage() != null ? e.getMessage() : "Google Sign-In failed.";
                        String lower = message.toLowerCase();
                        if (
                            lower.contains("developer error") ||
                            lower.contains("10:") ||
                            lower.contains("sha") ||
                            lower.contains("not configured") ||
                            lower.contains("reauth") ||
                            lower.contains("invalid client")
                        ) {
                            call.reject(
                                "Android Google Sign-In configuration mismatch. Register com.pulsechat.app with this APK's SHA-1 fingerprint in Firebase Console and rebuild with google-services.json.",
                                "GOOGLE_AUTH_CONFIG_ERROR"
                            );
                            return;
                        }
                        call.reject(message, "GOOGLE_AUTH_FAILED");
                    }
                }
            )
        );
    }

    @PluginMethod
    public void signOut(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null || activity.isFinishing()) {
            call.resolve();
            return;
        }

        CredentialManager credentialManager = CredentialManager.create(activity);
        credentialManager.clearCredentialStateAsync(
            new ClearCredentialStateRequest(),
            new CancellationSignal(),
            ContextCompat.getMainExecutor(activity),
            new CredentialManagerCallback<Void, ClearCredentialException>() {
                @Override
                public void onResult(Void unused) {
                    call.resolve();
                }

                @Override
                public void onError(@NonNull ClearCredentialException e) {
                    // Clearing credential state is best-effort on sign-out.
                    call.resolve();
                }
            }
        );
    }
}
