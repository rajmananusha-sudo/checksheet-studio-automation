package com.industowers.checksheetstudio

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.ContentValues
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.MediaStore
import android.text.InputType
import android.util.Base64
import android.view.View
import android.webkit.CookieManager
import android.webkit.GeolocationPermissions
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import java.io.File
import java.io.FileOutputStream

class MainActivity : AppCompatActivity() {

    companion object {
        const val DEFAULT_SERVER_URL = "https://rajmananusha-sudo.github.io/Newbuild-checksheet-studio/"
    }

    private lateinit var webView: WebView
    private lateinit var progressBar: ProgressBar
    private lateinit var serverLabel: TextView

    private var fileUploadCallback: ValueCallback<Array<Uri>>? = null
    private var cameraImageUri: Uri? = null
    private var pendingGeoOrigin: String? = null
    private var pendingGeoCallback: GeolocationPermissions.Callback? = null
    private var activeServerUrl: String = DEFAULT_SERVER_URL

    private val prefs by lazy { getSharedPreferences("checksheet_prefs", MODE_PRIVATE) }

    private val permissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { results ->
        val geoGranted = results[Manifest.permission.ACCESS_FINE_LOCATION] == true ||
            results[Manifest.permission.ACCESS_COARSE_LOCATION] == true
        pendingGeoCallback?.invoke(pendingGeoOrigin, geoGranted, false)
        pendingGeoCallback = null
        pendingGeoOrigin = null
    }

    private val fileChooserLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val callback = fileUploadCallback
        fileUploadCallback = null
        if (callback == null) return@registerForActivityResult

        if (result.resultCode != Activity.RESULT_OK) {
            callback.onReceiveValue(null)
            return@registerForActivityResult
        }

        val data = result.data
        val uris = mutableListOf<Uri>()
        if (data?.clipData != null) {
            for (i in 0 until data.clipData!!.itemCount) {
                uris.add(data.clipData!!.getItemAt(i).uri)
            }
        } else if (data?.data != null) {
            uris.add(data.data!!)
        } else if (cameraImageUri != null) {
            uris.add(cameraImageUri!!)
        }

        callback.onReceiveValue(if (uris.isEmpty()) null else uris.toTypedArray())
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        webView = findViewById(R.id.webView)
        progressBar = findViewById(R.id.progressBar)
        serverLabel = findViewById(R.id.serverLabel)

        findViewById<Button>(R.id.btnReload).setOnClickListener { loadServerUrl(activeServerUrl) }
        findViewById<Button>(R.id.btnChangeServer).setOnClickListener { promptServerUrl(forceCancelable = true) }

        configureWebView()
        requestStartupPermissions()

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webView.canGoBack()) {
                    webView.goBack()
                } else {
                    finish()
                }
            }
        })

        val savedUrl = prefs.getString("server_url", "")?.trim().orEmpty()
        activeServerUrl = if (savedUrl.isEmpty() || savedUrl.contains("trycloudflare.com", ignoreCase = true)) {
            prefs.edit().putString("server_url", DEFAULT_SERVER_URL).apply()
            DEFAULT_SERVER_URL
        } else {
            savedUrl
        }
        loadServerUrl(activeServerUrl)
    }

    private fun requestStartupPermissions() {
        val needed = mutableListOf<String>()
        listOf(
            Manifest.permission.CAMERA,
            Manifest.permission.ACCESS_FINE_LOCATION,
            Manifest.permission.ACCESS_COARSE_LOCATION
        ).forEach { perm ->
            if (ContextCompat.checkSelfPermission(this, perm) != PackageManager.PERMISSION_GRANTED) {
                needed.add(perm)
            }
        }
        if (needed.isNotEmpty()) {
            permissionLauncher.launch(needed.toTypedArray())
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun configureWebView() {
        val settings = webView.settings
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.databaseEnabled = true
        settings.setGeolocationEnabled(true)
        settings.allowFileAccess = true
        settings.allowContentAccess = true
        settings.javaScriptCanOpenWindowsAutomatically = true
        settings.mediaPlaybackRequiresUserGesture = false
        settings.mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
        settings.useWideViewPort = true
        settings.loadWithOverviewMode = true

        CookieManager.getInstance().setAcceptCookie(true)
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true)

        webView.addJavascriptInterface(AndroidBridge(), "AndroidBridge")

        webView.webViewClient = object : WebViewClient() {
            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                if (url != null && !url.startsWith("data:")) {
                    injectBlobDownloadInterceptor()
                }
            }

            override fun onReceivedError(
                view: WebView?,
                request: WebResourceRequest?,
                error: WebResourceError?
            ) {
                super.onReceivedError(view, request, error)
                if (request?.isForMainFrame == true) {
                    val desc = error?.description?.toString() ?: "Connection failed"
                    showConnectionErrorPage(desc)
                }
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onProgressChanged(view: WebView?, newProgress: Int) {
                progressBar.visibility = if (newProgress in 1..99) View.VISIBLE else View.GONE
                progressBar.progress = newProgress
            }

            override fun onGeolocationPermissionsShowPrompt(
                origin: String?,
                callback: GeolocationPermissions.Callback?
            ) {
                val hasFine = ContextCompat.checkSelfPermission(
                    this@MainActivity,
                    Manifest.permission.ACCESS_FINE_LOCATION
                ) == PackageManager.PERMISSION_GRANTED
                val hasCoarse = ContextCompat.checkSelfPermission(
                    this@MainActivity,
                    Manifest.permission.ACCESS_COARSE_LOCATION
                ) == PackageManager.PERMISSION_GRANTED

                if (hasFine || hasCoarse) {
                    callback?.invoke(origin, true, false)
                } else {
                    pendingGeoOrigin = origin
                    pendingGeoCallback = callback
                    permissionLauncher.launch(
                        arrayOf(
                            Manifest.permission.ACCESS_FINE_LOCATION,
                            Manifest.permission.ACCESS_COARSE_LOCATION
                        )
                    )
                }
            }

            override fun onShowFileChooser(
                webView: WebView?,
                filePathCallback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                fileUploadCallback?.onReceiveValue(null)
                fileUploadCallback = filePathCallback

                val hasCamera = ContextCompat.checkSelfPermission(
                    this@MainActivity,
                    Manifest.permission.CAMERA
                ) == PackageManager.PERMISSION_GRANTED
                val cameraIntent = if (hasCamera) createCameraIntent() else null
                if (!hasCamera) {
                    permissionLauncher.launch(arrayOf(Manifest.permission.CAMERA))
                }

                val contentIntent = Intent(Intent.ACTION_GET_CONTENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = "image/*"
                    if (fileChooserParams?.mode == FileChooserParams.MODE_OPEN_MULTIPLE) {
                        putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                    }
                }

                val chooser = Intent(Intent.ACTION_CHOOSER).apply {
                    putExtra(Intent.EXTRA_INTENT, contentIntent)
                    putExtra(Intent.EXTRA_TITLE, "Capture or Select Site Photo")
                    if (cameraIntent != null) {
                        putExtra(Intent.EXTRA_INITIAL_INTENTS, arrayOf(cameraIntent))
                    }
                }
                try {
                    fileChooserLauncher.launch(chooser)
                } catch (_: Exception) {
                    fileUploadCallback?.onReceiveValue(null)
                    fileUploadCallback = null
                }
                return true
            }
        }

        webView.setDownloadListener { url, _, contentDisposition, mimeType, _ ->
            if (url.startsWith("blob:") || url.startsWith("data:")) {
                val fallbackName = guessFilename(contentDisposition, mimeType)
                webView.evaluateJavascript(
                    """
                    (async function() {
                      try {
                        const resp = await fetch('$url');
                        const blob = await resp.blob();
                        const reader = new FileReader();
                        reader.onloadend = function() {
                          AndroidBridge.saveBase64File(reader.result, '$fallbackName', blob.type || '$mimeType');
                        };
                        reader.readAsDataURL(blob);
                      } catch (e) {}
                    })();
                    """.trimIndent(),
                    null
                )
            } else {
                val fallbackName = guessFilename(contentDisposition, mimeType)
                val tokenJs = "localStorage.getItem('civil-checksheet-auth-token-v1') || ''"
                webView.evaluateJavascript(tokenJs) { rawToken ->
                    val token = rawToken?.trim('"') ?: ""
                    downloadProtectedUrl(url, token, fallbackName, mimeType)
                }
            }
        }
    }

    private fun showConnectionErrorPage(reason: String) {
        val safeUrl = activeServerUrl.replace("<", "&lt;")
        val safeReason = reason.replace("<", "&lt;")
        val html = """
            <!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"/>
            <style>
              body{font-family:sans-serif;background:#f6f7f9;color:#17202a;padding:24px;margin:0;}
              .card{background:#fff;border:1px solid #dbe1e8;border-radius:12px;padding:20px;max-width:460px;margin:24px auto;}
              h2{margin:0 0 8px;font-size:18px;color:#17324d;}
              p{color:#475569;font-size:14px;line-height:1.5;}
              code{background:#f1f5f9;padding:2px 6px;border-radius:4px;word-break:break-all;}
              .btn{display:block;width:100%;padding:12px;margin-top:10px;border:0;border-radius:8px;font-size:15px;font-weight:700;cursor:pointer;}
              .primary{background:#0f766e;color:#fff;}
              .secondary{background:#e2e8f0;color:#17202a;}
            </style></head><body>
              <div class="card">
                <h2>Unable to Reach Server</h2>
                <p>Current Server URL:<br/><code>$safeUrl</code></p>
                <p>Details: <code>$safeReason</code></p>
                <p>Make sure the server is running or tap <strong>Change Server URL</strong> to enter the active HTTPS/Wi-Fi address.</p>
                <button class="btn primary" onclick="AndroidBridge.retryConnection()">Retry Connection</button>
                <button class="btn secondary" onclick="AndroidBridge.openServerPrompt()">Change Server URL</button>
              </div>
            </body></html>
        """.trimIndent()
        webView.loadDataWithBaseURL(null, html, "text/html", "utf-8", null)
    }

    private fun injectBlobDownloadInterceptor() {
        webView.evaluateJavascript(
            """
            (function() {
              if (window.__androidBlobHooked) return;
              window.__androidBlobHooked = true;
              const origClick = HTMLAnchorElement.prototype.click;
              HTMLAnchorElement.prototype.click = function() {
                if (this.href && this.href.startsWith('blob:') && this.download) {
                  const filename = this.download;
                  fetch(this.href).then(r => r.blob()).then(blob => {
                    const reader = new FileReader();
                    reader.onloadend = function() {
                      AndroidBridge.saveBase64File(reader.result, filename, blob.type || 'application/octet-stream');
                    };
                    reader.readAsDataURL(blob);
                  }).catch(() => origClick.apply(this, arguments));
                  return;
                }
                return origClick.apply(this, arguments);
              };
            })();
            """.trimIndent(),
            null
        )
    }

    private fun createCameraIntent(): Intent? {
        return try {
            val photoFile = File.createTempFile("site_photo_", ".jpg", cacheDir)
            val uri = FileProvider.getUriForFile(this, "${packageName}.fileprovider", photoFile)
            cameraImageUri = uri
            Intent(MediaStore.ACTION_IMAGE_CAPTURE).apply {
                putExtra(MediaStore.EXTRA_OUTPUT, uri)
                addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
            }
        } catch (_: Exception) {
            null
        }
    }

    private fun downloadProtectedUrl(url: String, token: String, filename: String, mimeType: String) {
        Thread {
            try {
                val conn = java.net.URL(url).openConnection() as java.net.HttpURLConnection
                if (token.isNotEmpty()) {
                    conn.setRequestProperty("Authorization", "Bearer $token")
                }
                conn.connect()
                val bytes = conn.inputStream.readBytes()
                val safeMime = mimeType.ifEmpty { "application/pdf" }
                runOnUiThread {
                    saveBytesToDownloads(bytes, filename, safeMime)
                }
            } catch (e: Exception) {
                runOnUiThread {
                    Toast.makeText(this, "Download failed: ${e.message}", Toast.LENGTH_LONG).show()
                }
            }
        }.start()
    }

    private fun guessFilename(contentDisposition: String?, mimeType: String?): String {
        val match = Regex("filename=\"?([^\";]+)\"?").find(contentDisposition ?: "")
        if (match != null) return match.groupValues[1]
        return if ((mimeType ?: "").contains("spreadsheet")) "Checksheet.xlsx" else "Checksheet_Report.pdf"
    }

    private fun saveBytesToDownloads(bytes: ByteArray, filename: String, mimeType: String) {
        try {
            val cleanName = filename.replace(Regex("[^a-zA-Z0-9._ -]+"), "_")
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                val values = ContentValues().apply {
                    put(MediaStore.Downloads.DISPLAY_NAME, cleanName)
                    put(MediaStore.Downloads.MIME_TYPE, mimeType)
                    put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
                }
                val uri = contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                if (uri != null) {
                    contentResolver.openOutputStream(uri)?.use { it.write(bytes) }
                    Toast.makeText(this, "Saved to Downloads: $cleanName", Toast.LENGTH_LONG).show()
                    try {
                        val openIntent = Intent(Intent.ACTION_VIEW).apply {
                            setDataAndType(uri, mimeType)
                            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                        }
                        startActivity(Intent.createChooser(openIntent, "Open Report"))
                    } catch (_: Exception) {}
                }
            } else {
                @Suppress("DEPRECATION")
                val dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
                dir.mkdirs()
                val out = File(dir, cleanName)
                FileOutputStream(out).use { it.write(bytes) }
                Toast.makeText(this, "Saved to Downloads: $cleanName", Toast.LENGTH_LONG).show()
            }
        } catch (e: Exception) {
            Toast.makeText(this, "Could not save file: ${e.message}", Toast.LENGTH_LONG).show()
        }
    }

    private fun promptServerUrl(forceCancelable: Boolean) {
        val current = prefs.getString("server_url", DEFAULT_SERVER_URL) ?: DEFAULT_SERVER_URL
        val container = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(48, 24, 48, 8)
        }
        val helper = TextView(this).apply {
            text = "Enter your Checksheet Studio Server URL (https://... works anywhere on 4G/5G/Wi-Fi):"
            textSize = 13f
            setPadding(0, 0, 0, 16)
        }
        val input = EditText(this).apply {
            inputType = InputType.TYPE_TEXT_VARIATION_URI
            setText(current)
            setSelection(text.length)
        }
        container.addView(helper)
        container.addView(input)

        AlertDialog.Builder(this)
            .setTitle("Connect to Checksheet Server")
            .setView(container)
            .setCancelable(forceCancelable)
            .setPositiveButton("Connect") { _, _ ->
                var raw = input.text.toString().trim().trimEnd('/')
                if (raw.isNotEmpty() && !raw.startsWith("http://") && !raw.startsWith("https://")) {
                    raw = "https://$raw"
                }
                if (raw.isNotEmpty()) {
                    activeServerUrl = raw
                    prefs.edit().putString("server_url", raw).apply()
                    loadServerUrl(raw)
                }
            }
            .apply {
                if (forceCancelable) setNegativeButton("Cancel", null)
            }
            .show()
    }

    private fun loadServerUrl(url: String) {
        activeServerUrl = url
        serverLabel.text = url.removePrefix("https://").removePrefix("http://")
        webView.loadUrl(url)
    }

    inner class AndroidBridge {
        @JavascriptInterface
        fun saveBase64File(dataUrl: String, filename: String, mimeType: String) {
            try {
                val base64Part = dataUrl.substringAfter("base64,", dataUrl)
                val bytes = Base64.decode(base64Part, Base64.DEFAULT)
                runOnUiThread {
                    saveBytesToDownloads(bytes, filename, mimeType)
                }
            } catch (e: Exception) {
                runOnUiThread {
                    Toast.makeText(this@MainActivity, "Save failed: ${e.message}", Toast.LENGTH_SHORT).show()
                }
            }
        }

        @JavascriptInterface
        fun openServerPrompt() {
            runOnUiThread { promptServerUrl(forceCancelable = true) }
        }

        @JavascriptInterface
        fun retryConnection() {
            runOnUiThread { loadServerUrl(activeServerUrl) }
        }
    }
}
