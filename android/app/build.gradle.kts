plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

// Versie en build komen uit hetzelfde bestand als bij Apple (TrackVersion.xcconfig in de hoofdmap van de repo).
fun trackValue(name: String): String {
    val line = rootProject.file("../TrackVersion.xcconfig").readLines()
        .first { it.trim().startsWith(name) && it.contains("=") }
    return line.substringAfter("=").trim()
}

fun publicValue(env: String, fallback: String): String =
    System.getenv(env)?.trim()?.takeIf { it.isNotEmpty() } ?: fallback

android {
    namespace = "nl.lrvdlinden.bingrtrack"
    compileSdk = 35

    defaultConfig {
        applicationId = "nl.lrvdlinden.bingrtrack"
        minSdk = 26
        targetSdk = 35
        versionCode = trackValue("TRACK_BUILD").toInt()
        versionName = trackValue("TRACK_VERSION")
        // Publieke Bingr-configuratie (geen geheimen); Actions-variabelen mogen ze overschrijven
        resValue("string", "bingr_url", publicValue("BINGR_SUPABASE_URL", "https://vjewsncmsxmhmhnoxwqx.supabase.co"))
        resValue("string", "bingr_key", publicValue("BINGR_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_lpIup6Omq5kW2k3oICGZ4g_HPGac5A3"))
        resValue("string", "trakt_id", publicValue("TRACK_TRAKT_CLIENT_ID", ""))
        buildConfigField("String", "WEB_URL", "\"https://track.bingr.online/app.html?shell=android\"")
    }

    buildTypes {
        release {
            // Zonder R8: de JavaScript-bruggen (@JavascriptInterface) blijven zo ongewijzigd. De workflow tekent de APK met apksigner.
            isMinifyEnabled = false
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    lint { abortOnError = false }
}

dependencies {
    val composeBom = platform("androidx.compose:compose-bom:2024.12.01")
    implementation(composeBom)
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.foundation:foundation")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-extended")
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.browser:browser:1.8.0")
    // Play In-App Review
    implementation("com.google.android.play:review:2.0.2")

    testImplementation("junit:junit:4.13.2")
}
