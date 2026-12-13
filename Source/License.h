#pragma once
#include <juce_core/juce_core.h>
#include <juce_data_structures/juce_data_structures.h>
#include <juce_events/juce_events.h>

// ---------------------------------------------------------------------------
// AZ BEATS licence / subscription model
//
//  Bepul (Free) : listen to everything, use up to N loops in the DAW
//                 (N comes from the catalog, default 10), admin-marked free
//                 loops are unlimited, AZ Modernize = diagnosis only.
//  Start        : whole library, AZ Modernize 5 files / month.
//  PRO          : everything unlimited.
//
// A licence key is issued by the admin (admin panel) after payment:
//    AZB1.<base64url(payload json)>.<hex signature>
// payload: {"u":user,"t":"start|pro","e":"YYYY-MM-DD","i":"YYYY-MM-DD",
//           "k":"<key id>","d":"<device code>[,<device code>]",
//           "p":"azbeats|azbeat|bundle"}   (no "p" = AZ BEATS, old keys)
// signature = SHA256(payload)^d mod n  (RSA, verified here with the public key)
//
// Protection:
//  - a key works only on the computer(s) whose device code it contains
//  - revoked keys: signed list config/revoked.txt (AZR1.<payload>.<sig>),
//    payload {"i":"YYYY-MM-DD","r":["<key id>", ...]}
//  - a paid key needs an online check at least every 14 days
//  - turning the computer clock back does not extend a subscription
//  - free-loop counter and dates are sealed to this computer and kept in
//    two places; manual edits lock the free allowance
// ---------------------------------------------------------------------------

enum class Tier { Free = 0, Start = 1, Pro = 2 };

juce::String tierName (Tier t);

struct LicenseInfo
{
    bool valid = false;
    Tier tier = Tier::Free;
    juce::String user;
    juce::String expires;   // YYYY-MM-DD
    juce::String keyId;
    juce::String error;     // human readable (Uzbek) if invalid
};

class LicenseManager
{
public:
    LicenseManager();
    ~LicenseManager();

    static constexpr int onlineCheckDays = 14;
    static constexpr const char* revokedUrl =
        "https://raw.githubusercontent.com/alifrecords/AZ-Beats/main/config/revoked.txt";

    // Parse + verify a key string. Does not store it.
    LicenseInfo verify (const juce::String& key) const;

    // Verify and, if valid, store. Returns the result.
    LicenseInfo activate (const juce::String& key);
    void deactivate();

    LicenseInfo current() const;           // re-checks expiry / revocation
    Tier tier() const                      { return current().tier; }

    // Online check (revoked list + server date). Async, throttled unless forced.
    void refreshOnline (bool force = false);
    juce::String getOnlineStatus() const;
    juce::String getLastOnline() const;    // YYYY-MM-DD or empty

    // --- free tier loop allowance --------------------------------------
    void setFreeLimit (int n)              { freeLimit = juce::jmax (0, n); }
    int  getFreeLimit() const              { return freeLimit; }
    int  usedFreeCount() const;
    bool hasUsed (const juce::String& loopId) const;
    // Can this loop be placed in the DAW (drag / export / pad)?
    bool canUseLoop (const juce::String& loopId, bool loopIsFree) const;
    // Call when a loop is actually used. Returns false if not allowed.
    bool registerLoopUse (const juce::String& loopId, bool loopIsFree);
    bool isCounterLocked() const;

    // --- AZ Modernize allowance ----------------------------------------
    int  modernizeQuota() const;           // -1 = unlimited, 0 = none
    int  modernizeUsedThisMonth() const;
    bool canModernizeExport (const juce::String& sourceId) const;
    bool registerModernizeExport (const juce::String& sourceId);

    // settings shared by the plug-in
    juce::PropertiesFile& settings()       { return *props; }
    bool hasPublicKey() const              { return publicKeyN.isNotEmpty(); }

    // Today's date that cannot go backwards (clock rollback guard)
    juce::String effectiveToday() const;
    static juce::String today();

    // sealed storage (settings file + mirror file); public for the offline tests
    juce::StringArray readSealedList (const juce::String& key, bool& tampered) const;
    void writeSealedList (const juce::String& key, const juce::StringArray& list);
    juce::String readSealedDate (const juce::String& key, bool& tampered) const;   // latest valid
    void writeSealedDate (const juce::String& key, const juce::String& ymd);
    juce::PropertiesFile& mirrorSettings()  { return *mirror; }

private:
    void writeSealed (const juce::String& key, const juce::String& value);

    bool checkSignature (const juce::String& text, const juce::String& prefix, juce::MemoryBlock& payload) const;
    void loadRevoked();
    void invalidateCache();
    juce::String monthKey() const;

    std::unique_ptr<juce::PropertiesFile> props, mirror;
    juce::String publicKeyE, publicKeyN;   // hex
    int freeLimit = 10;

    juce::CriticalSection cacheLock;
    mutable juce::String cachedKey, cachedDay;
    mutable int cachedEpoch = -1;
    mutable LicenseInfo cachedInfo;
    std::atomic<int> epoch { 0 };
    juce::StringArray revokedIds;          // guarded by cacheLock
    juce::String onlineStatus;             // guarded by cacheLock

    std::atomic<juce::int64> lastOnlineAttempt { 0 };
    juce::ThreadPool pool { 1 };
};
