#pragma once
#include <juce_core/juce_core.h>
#include <juce_events/juce_events.h>
#include <set>

// One loop / sample in the online library.
struct CatalogItem
{
    juce::String id, name, file, category, genre, key, type, added;
    juce::StringArray tags;
    double bpm = 0.0;      // 0 = one-shot / no tempo
    int bars = 0;          // 0 = unknown
    bool isFree = false;   // admin marked "bepul"
    bool isDemo = false;   // admin marked "namuna" (showcase)
    bool isNew = false;    // added within the last 14 days
    bool isEarly = false;  // added within the last 3 days: PRO early access
    juce::String pack;     // sample pack id ("" = none)
    int order = 0;         // admin defined order (catalog order)
    juce::int64 size = 0;
    bool hasLoudness = false;
    float lufs = 0.0f, tp = 0.0f;   // measured by the catalog builder

    bool isLoop() const    { return bpm > 0.0; }

    // Listening level: every loop is heard at about -14 LUFS (never above
    // -1 dBTP), so quiet or loud files do not jump out. The file placed in the
    // DAW is not changed.
    float monitorGainDb() const
    {
        if (! hasLoudness || lufs < -60.0f) return 0.0f;
        return juce::jlimit (-12.0f, 12.0f, juce::jmin (-14.0f - lufs, -1.0f - tp));
    }
};

// A sample pack: own section with a cover, up to 10 items
struct CatalogPack
{
    juce::String id, name, description, genre, cover;
    bool isFree = false;
    int count = 0;
};

// Downloads catalog.json and the audio files, keeps an offline cache.
class LibraryCatalog : public juce::ChangeBroadcaster
{
public:
    static constexpr const char* defaultUrl =
        "https://raw.githubusercontent.com/alifrecords/AZ-Beats/main/library/catalog.json";

    LibraryCatalog();
    ~LibraryCatalog() override;

    juce::String getUrl() const;
    void setUrlForTests (const juce::String& u) { urlOverride = u.trim(); }

    void refresh();                         // async; broadcasts change when done
    bool isLoading() const                  { return loading.load(); }
    juce::String getStatus() const;

    juce::Array<CatalogItem> getItems() const;
    const CatalogItem* find (const juce::String& id) const; // pointer valid until next refresh (message thread)
    juce::StringArray getCategories() const;
    juce::StringArray getGenres() const;
    juce::Array<CatalogPack> getPacks() const;
    int getFreeLimit() const                { return freeLimit; }

    // Local cache for audio files
    static juce::File getCacheDir();
    juce::File localFileFor (const CatalogItem& item) const;
    bool isCached (const CatalogItem& item) const;

    // Download (if needed) and call back on the message thread with the file
    // (or File() on failure).
    void ensureLocal (const CatalogItem& item, std::function<void (juce::File)> done);
    // Any other library file (e.g. a pack cover), cached under Library/files
    void ensureFile (const juce::String& relativePath, std::function<void (juce::File)> done);

    bool parse (const juce::String& jsonText); // public for tests

private:
    void loadFromCache();
    juce::URL resolve (const juce::String& relative) const;

    mutable juce::CriticalSection lock;
    void download (const juce::URL& url, const juce::File& target, std::function<void (juce::File)> done);
    juce::Array<CatalogItem> items;
    juce::Array<CatalogPack> packs;
    juce::String status, urlOverride;
    int freeLimit = 10;
    std::atomic<bool> loading { false };
    juce::ThreadPool pool { 2 };
    std::set<juce::String> inFlight;
};
