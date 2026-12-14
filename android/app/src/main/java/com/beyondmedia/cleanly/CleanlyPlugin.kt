package com.beyondmedia.cleanly

import android.app.Activity
import android.app.KeyguardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import androidx.activity.result.ActivityResult
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import org.json.JSONArray
import org.json.JSONObject

/**
 * The Android bridge for Cleanly. Method names and payload shapes follow shared/types.ts
 * one-to-one, so the same React UI talks to Electron, Capacitor or the demo mock.
 *
 * Heavy work happens in CleanlyCore on background coroutines; this class stays on the UI thread.
 */
@CapacitorPlugin(name = "Cleanly", permissions = [])
class CleanlyPlugin : Plugin() {

    val core: CleanlyCore by lazy {
        CleanlyCore(activity)
    }

    /** Progress events flow back to the WebView as they are emitted on worker threads. */
    override fun load() {
        core.notify = object : CleanlyCore.Notify {
            override fun progress(task: String, phase: String, done: Int, total: Int, current: String?) {
                val data = JSObject()
                    .put("task", task)
                    .put("phase", phase)
                    .put("done", done)
                    .put("total", total)
                if (current != null) data.put("current", current)
                notifyListeners("progress", data)
            }
        }
    }

    // ---- contract: system / disks ----

    @PluginMethod
    fun system(call: PluginCall) {
        resolve(call, core.system())
    }

    @PluginMethod
    fun disk(call: PluginCall) {
        resolve(call, core.disk())
    }

    @PluginMethod
    fun disks(call: PluginCall) {
        val arr = JSONArray()
        for (d in core.disks()) arr.put(d.toJson())
        resolve(call, JSONObject().put("value", arr))
    }

    // ---- contract: scans ----

    @PluginMethod
    fun scanJunk(call: PluginCall) {
        core.launch(asRef(call)) { it.scanJunk() }
    }

    @PluginMethod
    fun cleanJunk(call: PluginCall) {
        val ids = call.data.optJSONArray("ids") ?: JSONArray()
        val list = ArrayList<String>()
        for (i in 0 until ids.length()) {
            val v = ids.opt(i)
            if (v is String) list.add(v)
        }
        core.launch(asRef(call)) { it.cleanJunk(list) }
    }

    @PluginMethod
    fun scanSpaces(call: PluginCall) {
        val root = call.data.opt("root")
        val arg = if (root is String && root.isNotBlank()) root else null
        core.launch(asRef(call)) { it.scanSpaces(arg) }
    }

    @PluginMethod
    fun scanLargeFiles(call: PluginCall) {
        val min = call.data.optDouble("minBytes", -1.0)
        val minBytes = if (min.isFinite() && min >= 0) min.toLong() else null
        core.launch(asRef(call)) { it.scanLargeFiles(minBytes) }
    }

    @PluginMethod
    fun scanDuplicates(call: PluginCall) {
        core.launch(asRef(call)) { it.scanDuplicates() }
    }

    @PluginMethod
    fun cancelScan(call: PluginCall) {
        core.launch(asRef(call)) { it.cancelScan() }
    }

    @PluginMethod
    fun trashPaths(call: PluginCall) {
        val paths = call.data.optJSONArray("paths") ?: JSONArray()
        val list = ArrayList<String>()
        for (i in 0 until paths.length()) {
            val v = paths.opt(i)
            if (v is String) list.add(v)
        }
        core.launch(asRef(call)) { it.trashPaths(list) }
    }

    // ---- contract: files / apps / protection ----

    @PluginMethod
    fun fileIcons(call: PluginCall) {
        core.launch(asRef(call)) { it.fileIcons() }
    }

    @PluginMethod
    fun revealPath(call: PluginCall) {
        val path = call.data.optString("path", "")
        val err = core.revealPath(path)
        if (err == null) call.resolve() else call.reject(err)
    }

    @PluginMethod
    fun startupItems(call: PluginCall) {
        core.launch(asRef(call)) { it.startupItems() }
    }

    @PluginMethod
    fun setStartupItem(call: PluginCall) {
        call.reject("Apps cannot change other apps' startup on Android")
    }

    @PluginMethod
    fun installedApps(call: PluginCall) {
        core.launch(asRef(call)) { it.installedApps() }
    }

    /** Opens Android's own uninstall dialog for the app with this id. */
    @PluginMethod
    fun uninstallApp(call: PluginCall) {
        val id = call.data.optString("id", "")
        val uri = Uri.parse("package:$id")
        val intent = Intent(Intent.ACTION_DELETE, uri)
        startActivityForResult(call, intent, "uninstallResult")
    }

    @ActivityCallback
    private fun uninstallResult(call: PluginCall, result: ActivityResult) {
        val payload = JSObject()
        payload.put("ok", result.resultCode == Activity.RESULT_OK)
        payload.put("message", if (result.resultCode == Activity.RESULT_OK) "Uninstall dialog finished" else "Uninstall cancelled")
        resolve(call, payload)
    }

    @PluginMethod
    fun protection(call: PluginCall) {
        core.launch(asRef(call)) { it.protection() }
    }

    // ---- contract: settings / AI / misc ----

    @PluginMethod
    fun getSettings(call: PluginCall) {
        core.launch(asRef(call)) { it.getSettings() }
    }

    @PluginMethod
    fun setSettings(call: PluginCall) {
        val patch = call.data.optJSONObject("patch") ?: JSONObject()
        core.launch(asRef(call)) { it.setSettings(patch) }
    }

    @PluginMethod
    fun setApiKey(call: PluginCall) {
        val provider = call.data.optString("provider", "")
        val key = call.data.opt("key")
        val keyStr = when (key) {
            null, JSONObject.NULL -> null
            is String -> if (key.isBlank()) null else key
            else -> {
                call.reject("API key must be text")
                return
            }
        }
        core.launch(asRef(call)) { it.setApiKey(provider, keyStr) }
    }

    @PluginMethod
    fun askAi(call: PluginCall) {
        val question = call.data.optString("question", "")
        val context = call.data.optJSONObject("context") ?: JSONObject()
        core.launch(asRef(call)) { it.askAi(question, context) }
    }

    @PluginMethod
    fun tipsProfile(call: PluginCall) {
        call.reject("Tips are not part of the Android build")
    }

    @PluginMethod
    fun startTip(call: PluginCall) {
        call.reject("Tips are not part of the Android build")
    }

    @PluginMethod
    fun sendFeedback(call: PluginCall) {
        val payload = call.data
        core.launch(asRef(call)) { it.sendFeedback(payload) }
    }

    @PluginMethod
    fun openExternal(call: PluginCall) {
        val url = call.data.optString("url", "")
        try {
            val parsed = Uri.parse(url)
            if (parsed.scheme == "https") {
                context.startActivity(Intent(Intent.ACTION_VIEW, parsed).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                call.resolve()
            } else {
                call.reject("Only https links open outside the app")
            }
        } catch (e: Exception) {
            call.reject("Could not open that link")
        }
    }

    // ---- Android-specific helpers the web layer uses ----

    /** Whether the app can read/write primary shared storage ("All files access"). */
    @PluginMethod
    fun hasAllFilesAccess(call: PluginCall) {
        val payload = JSObject()
        payload.put("granted", Environment.isExternalStorageManager())
        resolve(call, payload)
    }

    /** Opens the All-files-access grant screen (Android 11+ special access). */
    @PluginMethod
    fun requestAllFilesAccess(call: PluginCall) {
        try {
            val intent = Intent(
                Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION,
                Uri.parse("package:" + (context?.packageName ?: return call.reject("No context"))),
            )
            startActivityForResult(call, intent, "allFilesResult")
        } catch (e: Exception) {
            // older devices without the dedicated screen fall back to the app details page
            try {
                startActivityForResult(
                    call,
                    Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + context?.packageName)),
                    "allFilesResult",
                )
            } catch (e2: Exception) {
                call.reject("Could not open the permission screen")
            }
        }
    }

    @ActivityCallback
    private fun allFilesResult(call: PluginCall, result: ActivityResult) {
        val payload = JSObject()
        payload.put("granted", Environment.isExternalStorageManager())
        resolve(call, payload)
    }

    /** Whether the user granted Usage access (special access, not a runtime permission). */
    @PluginMethod
    fun hasUsageAccess(call: PluginCall) {
        val payload = JSObject()
        payload.put("granted", core.usageAccessGranted())
        resolve(call, payload)
    }

    /** Opens the Usage access special-access screen. The result is visible when returning. */
    @PluginMethod
    fun requestUsageAccess(call: PluginCall) {
        try {
            startActivityForResult(call, Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS), "usageResult")
        } catch (e: Exception) {
            call.reject("Could not open the Usage access screen")
        }
    }

    @ActivityCallback
    private fun usageResult(call: PluginCall, result: ActivityResult) {
        val payload = JSObject()
        payload.put("granted", core.usageAccessGranted())
        resolve(call, payload)
    }

    /** Opens Android Settings > Storage so the user can clear other apps' caches themselves. */
    @PluginMethod
    fun openStorageSettings(call: PluginCall) {
        try {
            context.startActivity(Intent(Settings.ACTION_INTERNAL_STORAGE_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            call.resolve()
        } catch (e: Exception) {
            try {
                context.startActivity(Intent(Settings.ACTION_MANAGE_ALL_APPLICATIONS_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                call.resolve()
            } catch (e2: Exception) {
                call.reject("Could not open the storage settings")
            }
        }
    }

    /** Screen lock + security patch summary (Protection screen). */
    @PluginMethod
    fun securitySummary(call: PluginCall) {
        val km = activity?.getSystemService(Context.KEYGUARD_SERVICE) as? KeyguardManager
        val secure = km?.isDeviceSecure == true
        val patch = Build.VERSION.SECURITY_PATCH
        val payload = JSObject()
        payload.put("screenLock", secure)
        payload.put("securityPatch", patch)
        resolve(call, payload)
    }

    // ---- Android-only: the in-app Trash ----

    @PluginMethod
    fun listTrash(call: PluginCall) {
        core.launch(asRef(call)) { it.listTrash() }
    }

    @PluginMethod
    fun restoreFromTrash(call: PluginCall) {
        val id = call.data.optString("id", "")
        core.launch(asRef(call)) { it.restoreFromTrash(id) }
    }

    @PluginMethod
    fun emptyTrash(call: PluginCall) {
        val ids = call.data.optJSONArray("ids")
        val list: List<String>? = if (ids == null) null else (0 until ids.length()).mapNotNull { ids.opt(it) as? String }
        core.launch(asRef(call)) { it.emptyTrash(list) }
    }

    // ---- helpers ----

    /** Adapts a Capacitor PluginCall to CleanlyCore's PluginCallRef (JSObject is a JSONObject). */
    private fun asRef(call: PluginCall): PluginCallRef = object : PluginCallRef {
        override fun resolve(payload: JSONObject) {
            Handler(Looper.getMainLooper()).post { call.resolve(JSObject.fromJSONObject(payload)) }
        }

        override fun reject(message: String) {
            Handler(Looper.getMainLooper()).post { call.reject(message) }
        }
    }

    private fun resolve(call: PluginCall, payload: JSONObject) {
        call.resolve(JSObject.fromJSONObject(payload))
    }

    private fun resolve(call: PluginCall, payload: JSObject) {
        call.resolve(payload)
    }
}
