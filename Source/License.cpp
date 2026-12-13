#include "License.h"
#include "Security.h"
#include <juce_cryptography/juce_cryptography.h>
#include "BinaryData.h"

juce::String tierName (Tier t)
{
    switch (t)
    {
        case Tier::Pro:   return "PRO";
        case Tier::Start: return "Start";
        case Tier::Free:
        default:          return "Bepul";
    }
}

static juce::PropertiesFile::Options makeOptions()
{
    juce::PropertiesFile::Options o;
    // folder / file names kept from the first release so existing settings stay
    o.applicationName     = "AZ BETAS";
    o.filenameSuffix      = ".settings";
    o.folderName          = "Azimxodjayev Music/AZ BETAS";
    o.osxLibrarySubFolder = "Application Support";
    o.storageFormat       = juce::PropertiesFile::storeAsXML;
    o.millisecondsBeforeSaving = 300;
    o.processLock = nullptr;
    return o;
}

static juce::Time timeFromYmd (const juce::String& ymd)
{
    return juce::Time (ymd.substring (0, 4).getIntValue(), ymd.substring (5, 7).getIntValue() - 1,
                       ymd.substring (8, 10).getIntValue(), 12, 0);
}

static int daysBetween (const juce::String& fromYmd, const juce::String& toYmd)
{
    return (int) std::floor ((timeFromYmd (toYmd) - timeFromYmd (fromYmd)).inDays() + 0.5);
}

static bool isYmd (const juce::String& s)
{
    return s.length() == 10 && s[4] == '-' && s[7] == '-' && s.substring (0, 4).getIntValue() > 2000;
}

LicenseManager::LicenseManager()
{
    props = std::make_unique<juce::PropertiesFile> (makeOptions());
    auto mo = makeOptions();
    mirror = std::make_unique<juce::PropertiesFile> (azsec::mirrorFile(), mo);

    // public key: "<e hex>,<n hex>" (or "NONE" before the admin created one)
    auto pk = juce::String::fromUTF8 (BinaryData::license_public_key_txt,
                                      BinaryData::license_public_key_txtSize).trim();
    if (pk.containsChar (','))
    {
        publicKeyE = pk.upToFirstOccurrenceOf (",", false, false).trim();
        publicKeyN = pk.fromFirstOccurrenceOf (",", false, false).trim();
    }

    // one-time move from v1.0.0 (plain values) to sealed values
    if (! azsec::mirrorFile().existsAsFile() && props->getValue ("sealVersion") != "2")
    {
        auto& all = props->getAllProperties();
        juce::StringArray keys;
        for (auto& k : all.getAllKeys())
            if ((k == "usedLoops" || k.startsWith ("modernize_")) && ! all.containsKey (k + "_s"))
                keys.add (k);
        for (auto& k : keys)
            writeSealed (k, props->getValue (k));
        props->setValue ("sealVersion", "2");
        mirror->setValue ("sealVersion", "2");
        props->saveIfNeeded();
        mirror->saveIfNeeded();
    }
    loadRevoked();
}

LicenseManager::~LicenseManager()
{
    pool.removeAllJobs (true, 20000);
    props->saveIfNeeded();
    mirror->saveIfNeeded();
}

juce::String LicenseManager::today()
{
    return juce::Time::getCurrentTime().formatted ("%Y-%m-%d");
}

// ------------------------------------------------------------ sealed storage
void LicenseManager::writeSealed (const juce::String& key, const juce::String& value)
{
    auto s = azsec::seal (key + "=" + value);
    for (auto* p : { props.get(), mirror.get() })
    {
        p->setValue (key, value);
        p->setValue (key + "_s", s);
        p->saveIfNeeded();
    }
}

juce::StringArray LicenseManager::readSealedList (const juce::String& key, bool& tampered) const
{
    tampered = false;
    juce::StringArray result;
    for (auto* p : { props.get(), mirror.get() })
    {
        auto v = p->getValue (key);
        auto s = p->getValue (key + "_s");
        if (v.isEmpty() && s.isEmpty())
            continue;
        if (! azsec::checkSeal (key + "=" + v, s)) { tampered = true; continue; }
        juce::StringArray a;
        a.addTokens (v, "|", "");
        a.removeEmptyStrings();
        result.mergeArray (a, false);
    }
    return result;
}

void LicenseManager::writeSealedList (const juce::String& key, const juce::StringArray& list)
{
    writeSealed (key, list.joinIntoString ("|"));
}

juce::String LicenseManager::readSealedDate (const juce::String& key, bool& tampered) const
{
    tampered = false;
    juce::String best;
    for (auto* p : { props.get(), mirror.get() })
    {
        auto v = p->getValue (key);
        auto s = p->getValue (key + "_s");
        if (v.isEmpty() && s.isEmpty())
            continue;
        if (! isYmd (v) || ! azsec::checkSeal (key + "=" + v, s)) { tampered = true; continue; }
        if (v > best) best = v;
    }
    return best;
}

void LicenseManager::writeSealedDate (const juce::String& key, const juce::String& ymd)
{
    writeSealed (key, ymd);
}

juce::String LicenseManager::effectiveToday() const
{
    bool t = false;
    auto seen = readSealedDate ("maxSeen", t);
    auto now = today();
    if (now > seen)
    {
        const_cast<LicenseManager*> (this)->writeSealedDate ("maxSeen", now);
        return now;
    }
    return seen;   // clock is behind the latest date we have seen
}

void LicenseManager::invalidateCache()
{
    ++epoch;
}

// ------------------------------------------------------------ signatures
static bool base64UrlDecode (juce::String s, juce::MemoryBlock& out)
{
    s = s.replaceCharacter ('-', '+').replaceCharacter ('_', '/');
    while (s.length() % 4 != 0)
        s << "=";
    juce::MemoryOutputStream mo (out, false);
    return juce::Base64::convertFromBase64 (mo, s);
}

bool LicenseManager::checkSignature (const juce::String& textIn, const juce::String& prefix, juce::MemoryBlock& payloadBytes) const
{
    auto text = textIn.removeCharacters (" \t\r\n");
    if (! hasPublicKey() || ! text.startsWith (prefix + "."))
        return false;

    auto rest    = text.substring (prefix.length() + 1);
    auto payload = rest.upToFirstOccurrenceOf (".", false, false);
    auto sigHex  = rest.fromFirstOccurrenceOf (".", false, false);
    payloadBytes.reset();
    if (payload.isEmpty() || sigHex.isEmpty() || ! base64UrlDecode (payload, payloadBytes))
        return false;

    // signature check: sig^e mod n == SHA256(payload) (little-endian integer)
    juce::SHA256 sha (payloadBytes.getData(), payloadBytes.getSize());
    juce::BigInteger expected;
    expected.loadFromMemoryBlock (sha.getRawData());

    juce::BigInteger sig, e, n;
    sig.parseString (sigHex, 16);
    e.parseString (publicKeyE, 16);
    n.parseString (publicKeyN, 16);
    if (sig.isZero() || n.isZero() || sig >= n)
        return false;

    sig.exponentModulo (e, n);
    return sig == expected;
}

void LicenseManager::loadRevoked()
{
    juce::MemoryBlock payload;
    juce::StringArray ids;
    if (checkSignature (props->getValue ("revokedList"), "AZR1", payload))
    {
        auto json = juce::JSON::parse (payload.toString());
        if (auto* arr = json["r"].getArray())
            for (auto& v : *arr)
                ids.add (v.toString());
    }
    const juce::ScopedLock sl (cacheLock);
    revokedIds = ids;
}

// ------------------------------------------------------------ keys
LicenseInfo LicenseManager::verify (const juce::String& keyIn) const
{
    LicenseInfo info;
    auto key = keyIn.removeCharacters (" \t\r\n");

    if (key.isEmpty())                  { info.error = "Kalit kiritilmagan"; return info; }
    if (! key.startsWith ("AZB1."))     { info.error = "Kalit formati noto'g'ri"; return info; }
    if (! hasPublicKey())               { info.error = "Plaginda ochiq kalit yo'q (admin hali sozlamagan)"; return info; }

    juce::MemoryBlock payloadBytes;
    if (! checkSignature (key, "AZB1", payloadBytes))
    {
        info.error = "Imzo tasdiqlanmadi - kalit haqiqiy emas";
        return info;
    }

    auto json = juce::JSON::parse (payloadBytes.toString());
    if (! json.isObject())
    {
        info.error = "Kalit ma'lumoti o'qilmadi";
        return info;
    }

    info.user    = json["u"].toString();
    info.expires = json["e"].toString();
    info.keyId   = json["k"].toString();
    auto t       = json["t"].toString().toLowerCase();
    info.tier    = t == "pro" ? Tier::Pro : (t == "start" ? Tier::Start : Tier::Free);

    // product: AZ BEATS keys have no "p" (old) or p = "azbeats" / "bundle"; AZ BEAT keys do not work here
    {
        auto prod = json["p"].toString().toLowerCase();
        if (prod.isNotEmpty() && prod != "azbeats" && prod != "bundle")
        {
            info.error = "Bu kalit boshqa mahsulot uchun (" + prod.toUpperCase() + ")";
            info.tier = Tier::Free;
            return info;
        }
    }

    // device binding
    juce::StringArray devices;
    devices.addTokens (json["d"].toString().toUpperCase(), ",", "");
    devices.trim();
    devices.removeEmptyStrings();
    if (info.keyId.isEmpty() || devices.isEmpty())
    {
        info.error = "Eski kalit formati - admindan yangi kalit so'rang";
        info.tier = Tier::Free;
        return info;
    }
    if (! devices.contains (azsec::deviceCode()))
    {
        info.error = "Bu kalit boshqa kompyuter uchun berilgan (sizning ID: " + azsec::deviceCode() + ")";
        info.tier = Tier::Free;
        return info;
    }

    {
        const juce::ScopedLock sl (cacheLock);
        if (revokedIds.contains (info.keyId))
        {
            info.error = "Bu kalit bekor qilingan. Admin bilan bog'laning.";
            info.tier = Tier::Free;
            return info;
        }
    }

    const auto now = effectiveToday();
    if (info.expires.isEmpty() || info.expires < now)
    {
        info.error = "Obuna muddati tugagan (" + info.expires + ")";
        info.tier  = Tier::Free;
        return info;
    }

    info.valid = true;
    return info;
}

LicenseInfo LicenseManager::activate (const juce::String& key)
{
    auto info = verify (key);
    if (info.valid)
    {
        props->setValue ("licenseKey", key.removeCharacters (" \t\r\n"));
        props->saveIfNeeded();
        // first activation date of this key starts the offline grace period
        bool t = false;
        auto actKey = "act_" + info.keyId;
        if (readSealedDate (actKey, t).isEmpty())
            writeSealedDate (actKey, effectiveToday());
        invalidateCache();
        refreshOnline (true);
    }
    return info;
}

void LicenseManager::deactivate()
{
    props->removeValue ("licenseKey");
    props->saveIfNeeded();
    invalidateCache();
}

LicenseInfo LicenseManager::current() const
{
    auto key = props->getValue ("licenseKey");
    if (key.isEmpty())
        return {};
    const juce::ScopedLock sl (cacheLock);
    auto day = effectiveToday();
    if (key != cachedKey || day != cachedDay || cachedEpoch != epoch.load())
    {
        cachedInfo = verify (key);
        cachedKey = key;
        cachedDay = day;
        cachedEpoch = epoch.load();

        if (cachedInfo.valid)
        {
            // a paid key needs an online check at least every N days
            bool t1 = false, t2 = false;
            auto last = readSealedDate ("lastOnline", t1);
            auto act  = readSealedDate ("act_" + cachedInfo.keyId, t2);
            auto ref  = juce::jmax (last, act);
            if (ref.isEmpty() || daysBetween (ref, day) > onlineCheckDays)
            {
                cachedInfo.valid = false;
                cachedInfo.tier = Tier::Free;
                cachedInfo.error = "Obunani tekshirish uchun internetga ulaning va \"Yangilash\"ni bosing ("
                                 + juce::String (onlineCheckDays) + " kunda bir marta)";
            }
        }
    }
    return cachedInfo;
}

// ------------------------------------------------------------ online check
void LicenseManager::refreshOnline (bool force)
{
    auto now = juce::Time::currentTimeMillis();
    if (! force && now - lastOnlineAttempt.load() < 10 * 60 * 1000)
        return;
    lastOnlineAttempt = now;

    pool.addJob ([this]
    {
        juce::URL u (juce::String (revokedUrl) + "?t=" + juce::String (juce::Time::currentTimeMillis() / 60000));
        int code = 0;
        juce::StringPairArray headers;
        juce::String text;
        if (auto stream = u.createInputStream (juce::URL::InputStreamOptions (juce::URL::ParameterHandling::inAddress)
                                                   .withConnectionTimeoutMs (15000)
                                                   .withStatusCode (&code)
                                                   .withResponseHeaders (&headers)))
            text = stream->readEntireStreamAsString().trim();

        juce::MemoryBlock payload;
        const bool ok = code == 200 && checkSignature (text, "AZR1", payload);
        juce::String status;
        if (ok)
        {
            auto serverDay = azsec::dateFromHttpHeader (headers.getValue ("Date", headers.getValue ("date", {})));
            if (serverDay.isEmpty())
                serverDay = today();

            props->setValue ("revokedList", text);
            props->saveIfNeeded();
            loadRevoked();

            // server time is trusted; local clock may be behind or ahead
            bool t = false;
            auto seen = readSealedDate ("maxSeen", t);
            if (t || serverDay > seen)
                writeSealedDate ("maxSeen", serverDay);
            writeSealedDate ("lastOnline", serverDay);
            status = "Onlayn tekshirildi: " + serverDay;
        }
        else
        {
            status = code == 0 ? "Onlayn tekshiruv: internet yo'q"
                               : "Onlayn tekshiruv o'tmadi (" + juce::String (code) + ")";
        }
        {
            const juce::ScopedLock sl (cacheLock);
            onlineStatus = status;
        }
        invalidateCache();
    });
}

juce::String LicenseManager::getOnlineStatus() const
{
    const juce::ScopedLock sl (cacheLock);
    return onlineStatus;
}

juce::String LicenseManager::getLastOnline() const
{
    bool t = false;
    return readSealedDate ("lastOnline", t);
}

// ------------------------------------------------------------ free allowance
bool LicenseManager::isCounterLocked() const
{
    bool t = false;
    readSealedList ("usedLoops", t);
    return t;
}

int LicenseManager::usedFreeCount() const
{
    bool t = false;
    auto used = readSealedList ("usedLoops", t);
    return t ? juce::jmax (freeLimit, used.size()) : used.size();
}

bool LicenseManager::hasUsed (const juce::String& id) const
{
    bool t = false;
    return readSealedList ("usedLoops", t).contains (id);
}

bool LicenseManager::canUseLoop (const juce::String& id, bool loopIsFree) const
{
    if (tier() != Tier::Free || loopIsFree)
        return true;
    bool t = false;
    auto used = readSealedList ("usedLoops", t);
    if (used.contains (id))
        return true;
    return ! t && used.size() < freeLimit;
}

bool LicenseManager::registerLoopUse (const juce::String& id, bool loopIsFree)
{
    if (! canUseLoop (id, loopIsFree))
        return false;

    if (tier() == Tier::Free && ! loopIsFree)
    {
        bool t = false;
        auto used = readSealedList ("usedLoops", t);
        if (! used.contains (id))
        {
            used.add (id);
            writeSealedList ("usedLoops", used);
        }
    }
    return true;
}

// ------------------------------------------------------------ modernize
juce::String LicenseManager::monthKey() const
{
    return "modernize_" + effectiveToday().substring (0, 7);
}

int LicenseManager::modernizeQuota() const
{
    switch (tier())
    {
        case Tier::Pro:   return -1;
        case Tier::Start: return 5;
        case Tier::Free:
        default:          return 0;
    }
}

int LicenseManager::modernizeUsedThisMonth() const
{
    bool t = false;
    auto used = readSealedList (monthKey(), t);
    return t ? 5 : used.size();
}

bool LicenseManager::canModernizeExport (const juce::String& sourceId) const
{
    auto q = modernizeQuota();
    if (q < 0) return true;
    if (q == 0) return false;
    bool t = false;
    auto used = readSealedList (monthKey(), t);
    if (used.contains (sourceId)) return true;
    return ! t && used.size() < q;
}

bool LicenseManager::registerModernizeExport (const juce::String& sourceId)
{
    if (! canModernizeExport (sourceId))
        return false;
    if (modernizeQuota() > 0)
    {
        bool t = false;
        auto used = readSealedList (monthKey(), t);
        if (! used.contains (sourceId))
        {
            used.add (sourceId);
            writeSealedList (monthKey(), used);
        }
    }
    return true;
}
