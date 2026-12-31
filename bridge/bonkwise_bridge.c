/*
 * Read-only IL2CPP live bridge for Bonkwise (Linux).
 *
 * Load via Steam Launch Options:
 *   LD_PRELOAD=/home/<user>/.config/Bonkwise/bonkwise-bridge.so %command%
 *
 * Every 500ms, reads SaveManager.Instance's live in-memory progression and stats
 * plus DataManager's exact ShopItemData.GetLevelPrice() values using Unity's
 * exported IL2CPP reflection API (zero hardcoded offsets, read-only), and writes
 * them atomically to ~/.config/Bonkwise/live.json.
 */
#define _GNU_SOURCE
#include <dlfcn.h>
#include <fcntl.h>
#include <pthread.h>
#include <stdarg.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <unistd.h>

/* Pin glibc symbols to 2.2.5 so the library loads inside Steam's older Linux Runtime (glibc 2.31). */
#if defined(__linux__) && defined(__x86_64__)
__asm__(".symver dlopen,dlopen@GLIBC_2.2.5");
__asm__(".symver dlsym,dlsym@GLIBC_2.2.5");
__asm__(".symver pthread_create,pthread_create@GLIBC_2.2.5");
__asm__(".symver pthread_detach,pthread_detach@GLIBC_2.2.5");
#endif

typedef void Il2CppDomain;
typedef void Il2CppAssembly;
typedef void Il2CppImage;
typedef void Il2CppClass;
typedef void FieldInfo;
typedef void MethodInfo;
typedef void Il2CppType;
typedef void Il2CppObject;
typedef void Il2CppString;
typedef void Il2CppThread;

typedef Il2CppDomain *(*fn_domain_get)(void);
typedef const Il2CppAssembly **(*fn_domain_get_assemblies)(const Il2CppDomain *, size_t *);
typedef const Il2CppImage *(*fn_assembly_get_image)(const Il2CppAssembly *);
typedef Il2CppClass *(*fn_class_from_name)(const Il2CppImage *, const char *, const char *);
typedef FieldInfo *(*fn_class_get_fields)(Il2CppClass *, void **);
typedef FieldInfo *(*fn_class_get_field_from_name)(Il2CppClass *, const char *);
typedef const Il2CppType *(*fn_field_get_type)(FieldInfo *);
typedef char *(*fn_type_get_name)(const Il2CppType *);
typedef void (*fn_free)(void *);
typedef void (*fn_field_get_value)(Il2CppObject *, FieldInfo *, void *);
typedef void (*fn_field_static_get_value)(FieldInfo *, void *);
typedef const MethodInfo *(*fn_class_get_method_from_name)(Il2CppClass *, const char *, int);
typedef Il2CppObject *(*fn_runtime_invoke)(const MethodInfo *, void *, void **, Il2CppObject **);
typedef Il2CppThread *(*fn_thread_attach)(Il2CppDomain *);
typedef void (*fn_thread_detach)(Il2CppThread *);
typedef const uint16_t *(*fn_string_chars)(Il2CppString *);
typedef int32_t (*fn_string_length)(Il2CppString *);
typedef void *(*fn_object_unbox)(Il2CppObject *);

typedef struct {
  fn_domain_get domain_get;
  fn_domain_get_assemblies domain_get_assemblies;
  fn_assembly_get_image assembly_get_image;
  fn_class_from_name class_from_name;
  fn_class_get_fields class_get_fields;
  fn_class_get_field_from_name class_get_field_from_name;
  fn_field_get_type field_get_type;
  fn_type_get_name type_get_name;
  fn_free il2cpp_free;
  fn_field_get_value field_get_value;
  fn_field_static_get_value field_static_get_value;
  fn_class_get_method_from_name class_get_method_from_name;
  fn_runtime_invoke runtime_invoke;
  fn_thread_attach thread_attach;
  fn_thread_detach thread_detach;
  fn_string_chars string_chars;
  fn_string_length string_length;
  fn_object_unbox object_unbox;
} Il2CppApi;

static volatile int g_running = 0;
static char g_out_path[512];
static char g_tmp_path[520];
static char g_log_path[520];

static void bridge_log(const char *fmt, ...) {
  if (!g_log_path[0]) return;
  int fd = open(g_log_path, O_WRONLY | O_CREAT | O_APPEND, 0600);
  if (fd < 0) return;
  char buf[512];
  va_list ap;
  va_start(ap, fmt);
  int n = vsnprintf(buf, sizeof(buf), fmt, ap);
  va_end(ap);
  if (n > 0) {
    if ((size_t)n >= sizeof(buf)) n = (int)sizeof(buf) - 1;
    ssize_t unused = write(fd, buf, (size_t)n);
    (void)unused;
  }
  close(fd);
}

static int is_megabonk_process(void) {
  char exe[512];
  ssize_t n = readlink("/proc/self/exe", exe, sizeof(exe) - 1);
  if (n <= 0) return 0;
  exe[n] = '\0';
  return strstr(exe, "Megabonk") != NULL;
}

static int resolve_api(void *handle, Il2CppApi *api) {
#define LOAD(field, sym)                                     \
  do {                                                       \
    api->field = dlsym(handle, #sym);                        \
    if (!api->field) api->field = dlsym(RTLD_DEFAULT, #sym); \
    if (!api->field) return 0;                               \
  } while (0)
  LOAD(domain_get, il2cpp_domain_get);
  LOAD(domain_get_assemblies, il2cpp_domain_get_assemblies);
  LOAD(assembly_get_image, il2cpp_assembly_get_image);
  LOAD(class_from_name, il2cpp_class_from_name);
  LOAD(class_get_fields, il2cpp_class_get_fields);
  LOAD(class_get_field_from_name, il2cpp_class_get_field_from_name);
  LOAD(field_get_type, il2cpp_field_get_type);
  LOAD(type_get_name, il2cpp_type_get_name);
  LOAD(il2cpp_free, il2cpp_free);
  LOAD(field_get_value, il2cpp_field_get_value);
  LOAD(field_static_get_value, il2cpp_field_static_get_value);
  LOAD(class_get_method_from_name, il2cpp_class_get_method_from_name);
  LOAD(runtime_invoke, il2cpp_runtime_invoke);
  LOAD(thread_attach, il2cpp_thread_attach);
  LOAD(thread_detach, il2cpp_thread_detach);
  LOAD(string_chars, il2cpp_string_chars);
  LOAD(string_length, il2cpp_string_length);
  LOAD(object_unbox, il2cpp_object_unbox);
#undef LOAD
  return 1;
}

static Il2CppClass *find_class(const Il2CppApi *api, Il2CppDomain *domain, const char *ns,
                               const char *name) {
  size_t count = 0;
  const Il2CppAssembly **assemblies = api->domain_get_assemblies(domain, &count);
  if (!assemblies) return NULL;
  for (size_t i = 0; i < count; i++) {
    const Il2CppImage *img = api->assembly_get_image(assemblies[i]);
    if (!img) continue;
    Il2CppClass *cls = api->class_from_name(img, ns, name);
    if (cls) return cls;
  }
  return NULL;
}

static Il2CppObject *get_singleton(const Il2CppApi *api, Il2CppClass *cls) {
  if (!cls) return NULL;
  const MethodInfo *getter = api->class_get_method_from_name(cls, "get_Instance", 0);
  if (getter) {
    Il2CppObject *exc = NULL;
    Il2CppObject *inst = api->runtime_invoke(getter, NULL, NULL, &exc);
    if (!exc && inst) return inst;
  }
  FieldInfo *f = api->class_get_field_from_name(cls, "<Instance>k__BackingField");
  if (!f) f = api->class_get_field_from_name(cls, "Instance");
  if (!f) f = api->class_get_field_from_name(cls, "instance");
  if (f) {
    Il2CppObject *inst = NULL;
    api->field_static_get_value(f, &inst);
    if (inst) return inst;
  }
  return NULL;
}

static char *utf16_to_utf8(const uint16_t *src, int32_t len, size_t *out_len) {
  char *buf = malloc((size_t)len * 3 + 1);
  if (!buf) return NULL;
  size_t o = 0;
  for (int32_t i = 0; i < len; i++) {
    uint32_t c = src[i];
    if (c < 0x80) {
      buf[o++] = (char)c;
    } else if (c < 0x800) {
      buf[o++] = (char)(0xC0 | (c >> 6));
      buf[o++] = (char)(0x80 | (c & 0x3F));
    } else {
      buf[o++] = (char)(0xE0 | (c >> 12));
      buf[o++] = (char)(0x80 | ((c >> 6) & 0x3F));
      buf[o++] = (char)(0x80 | (c & 0x3F));
    }
  }
  buf[o] = '\0';
  if (out_len) *out_len = o;
  return buf;
}

static char *serialize_obj(const Il2CppApi *api, const MethodInfo *serialize, int nargs,
                           Il2CppObject *obj, size_t *out_len) {
  if (!obj || !serialize) return NULL;
  int32_t formatting = 0;
  void *args[2] = {obj, &formatting};
  Il2CppObject *exc = NULL;
  Il2CppString *str = api->runtime_invoke(serialize, NULL, nargs == 2 ? args : args, &exc);
  if (exc || !str) return NULL;
  const uint16_t *chars = api->string_chars(str);
  int32_t len = api->string_length(str);
  if (!chars || len <= 0) return NULL;
  return utf16_to_utf8(chars, len, out_len);
}

static void write_atomic(const char *data, size_t len) {
  int fd = open(g_tmp_path, O_WRONLY | O_CREAT | O_TRUNC, 0600);
  if (fd < 0) return;
  size_t written = 0;
  while (written < len) {
    ssize_t n = write(fd, data + written, len - written);
    if (n <= 0) {
      close(fd);
      unlink(g_tmp_path);
      return;
    }
    written += (size_t)n;
  }
  close(fd);
  rename(g_tmp_path, g_out_path);
}

/* Queries DataManager.GetShopItemData(eShopItem).GetLevelPrice(level) for every shop item. */
static void build_shop_prices_json(const Il2CppApi *api, Il2CppDomain *domain, char *out,
                                   size_t out_sz) {
  static const struct {
    int id;
    const char *key;
    int max_lv;
  } items[] = {
      {0, "Silver", 20},  {1, "Refresh", 6}, {2, "Skip", 6},    {3, "Banish", 6},
      {4, "Weapons", 2},  {5, "Tomes", 2},   {6, "Boombox", 1}, {7, "Toggler", 1},
  };
  Il2CppClass *dm_cls = find_class(api, domain, "", "DataManager");
  Il2CppClass *shop_cls = find_class(api, domain, "", "ShopItemData");
  Il2CppObject *dm = get_singleton(api, dm_cls);
  if (!dm || !dm_cls || !shop_cls) {
    snprintf(out, out_sz, "{}");
    return;
  }
  const MethodInfo *get_shop = api->class_get_method_from_name(dm_cls, "GetShopItemData", 1);
  const MethodInfo *get_price = api->class_get_method_from_name(shop_cls, "GetLevelPrice", 1);
  if (!get_shop || !get_price) {
    snprintf(out, out_sz, "{}");
    return;
  }
  size_t pos = 0;
  pos += (size_t)snprintf(out + pos, out_sz - pos, "{");
  int first_item = 1;
  for (size_t i = 0; i < sizeof(items) / sizeof(items[0]); i++) {
    int32_t eid = items[i].id;
    void *a1[1] = {&eid};
    Il2CppObject *exc = NULL;
    Il2CppObject *sdata = api->runtime_invoke(get_shop, dm, a1, &exc);
    if (exc || !sdata) continue;
    if (!first_item) pos += (size_t)snprintf(out + pos, out_sz - pos, ",");
    first_item = 0;
    pos += (size_t)snprintf(out + pos, out_sz - pos, "\"%s\":[", items[i].key);
    for (int32_t lv = 0; lv < items[i].max_lv; lv++) {
      void *a2[1] = {&lv};
      exc = NULL;
      Il2CppObject *res = api->runtime_invoke(get_price, sdata, a2, &exc);
      int32_t price = (!exc && res) ? *(int32_t *)api->object_unbox(res) : -1;
      pos += (size_t)snprintf(out + pos, out_sz - pos, "%s%d", lv ? "," : "", price);
    }
    pos += (size_t)snprintf(out + pos, out_sz - pos, "]");
  }
  pos += (size_t)snprintf(out + pos, out_sz - pos, "}");
  (void)pos;
}

/* Queries UnlockableBase.GetPrice() for every character, weapon, tome and item via DataManager. */
static void build_unlock_prices_json(const Il2CppApi *api, Il2CppDomain *domain, char *out,
                                     size_t out_sz) {
  Il2CppClass *dm_cls = find_class(api, domain, "", "DataManager");
  Il2CppClass *ub_cls = find_class(api, domain, "Assets.Scripts.Saves___Serialization.Progression.Achievements", "UnlockableBase");
  if (!ub_cls) ub_cls = find_class(api, domain, "", "UnlockableBase");
  Il2CppClass *uobj_cls = find_class(api, domain, "UnityEngine", "Object");
  Il2CppObject *dm = get_singleton(api, dm_cls);
  if (!dm || !dm_cls || !uobj_cls) {
    snprintf(out, out_sz, "{}");
    return;
  }
  const MethodInfo *get_name = api->class_get_method_from_name(uobj_cls, "get_name", 0);
  const MethodInfo *get_price = ub_cls ? api->class_get_method_from_name(ub_cls, "GetPrice", 0) : NULL;
  const MethodInfo *get_char = api->class_get_method_from_name(dm_cls, "GetCharacterData", 1);
  if (!get_name || !get_price) {
    snprintf(out, out_sz, "{}");
    return;
  }
  size_t pos = 0;
  pos += (size_t)snprintf(out + pos, out_sz - pos, "{");
  int first = 1;
  if (get_char) {
    for (int32_t cid = 0; cid < 32; cid++) {
      void *a1[1] = {&cid};
      Il2CppObject *exc = NULL;
      Il2CppObject *cdata = api->runtime_invoke(get_char, dm, a1, &exc);
      if (exc || !cdata) continue;
      exc = NULL;
      Il2CppString *nstr = api->runtime_invoke(get_name, cdata, NULL, &exc);
      if (exc || !nstr) continue;
      exc = NULL;
      Il2CppObject *pres = api->runtime_invoke(get_price, cdata, NULL, &exc);
      if (exc || !pres) continue;
      int32_t price = *(int32_t *)api->object_unbox(pres);
      size_t nlen = 0;
      char *name = utf16_to_utf8(api->string_chars(nstr), api->string_length(nstr), &nlen);
      if (name && nlen > 0 && pos + nlen + 32 < out_sz) {
        pos += (size_t)snprintf(out + pos, out_sz - pos, "%s\"%s\":%d", first ? "" : ",", name,
                                price);
        first = 0;
      }
      free(name);
    }
  }
  snprintf(out + pos, out_sz - pos, "}");
}

static void *bridge_thread(void *arg) {
  (void)arg;
  Il2CppApi api;
  void *ga = NULL;

  bridge_log("bridge started (pid=%d)\n", (int)getpid());

  while (g_running) {
    ga = dlopen("GameAssembly.so", RTLD_NOLOAD | RTLD_LAZY);
    if (ga && resolve_api(ga, &api) && api.domain_get()) break;
    usleep(500000);
  }
  if (!g_running) return NULL;
  bridge_log("resolved GameAssembly.so & IL2CPP API\n");

  Il2CppDomain *domain = api.domain_get();

  Il2CppClass *save_mgr_cls = NULL;
  FieldInfo *prog_field = NULL;
  FieldInfo *stats_field = NULL;
  const MethodInfo *serialize = NULL;
  int serialize_args = 1;
  char shop_prices[2048] = "{}";
  char unlock_prices[8192] = "{}";
  int got_prices = 0;
  int got_unlock_prices = 0;
  int logged_ready = 0;

  char *last_payload = NULL;
  size_t last_len = 0;

  while (g_running) {
    /* Attach only for the brief read and detach before sleeping so il2cpp_shutdown never deadlocks on Win+Q. */
    Il2CppThread *thread = api.thread_attach(domain);
    if (!thread) {
      usleep(500000);
      continue;
    }

    if (!save_mgr_cls) {
      save_mgr_cls = find_class(&api, domain, "", "SaveManager");
      if (save_mgr_cls) {
        prog_field = api.class_get_field_from_name(save_mgr_cls, "progression");
        stats_field = api.class_get_field_from_name(save_mgr_cls, "stats");
        void *iter = NULL;
        FieldInfo *f;
        while ((!prog_field || !stats_field) &&
               (f = api.class_get_fields(save_mgr_cls, &iter)) != NULL) {
          const Il2CppType *t = api.field_get_type(f);
          char *tname = t ? api.type_get_name(t) : NULL;
          if (tname) {
            if (!prog_field && strstr(tname, "ProgressionSaveFile")) prog_field = f;
            if (!stats_field && strstr(tname, "StatsSaveFile")) stats_field = f;
            api.il2cpp_free(tname);
          }
        }
        bridge_log("SaveManager found: prog_field=%p stats_field=%p\n", (void *)prog_field,
                   (void *)stats_field);
      }
    }
    if (!serialize) {
      Il2CppClass *jc = find_class(&api, domain, "Newtonsoft.Json", "JsonConvert");
      if (jc) {
        serialize = api.class_get_method_from_name(jc, "SerializeObject", 1);
        serialize_args = 1;
        if (!serialize) {
          serialize = api.class_get_method_from_name(jc, "SerializeObject", 2);
          serialize_args = 2;
        }
      }
      if (!serialize) {
        Il2CppClass *ju = find_class(&api, domain, "UnityEngine", "JsonUtility");
        if (ju) {
          serialize = api.class_get_method_from_name(ju, "ToJson", 1);
          serialize_args = 1;
        }
      }
      if (serialize) bridge_log("serializer found (nargs=%d)\n", serialize_args);
    }

    if (!got_prices) {
      build_shop_prices_json(&api, domain, shop_prices, sizeof(shop_prices));
      if (strlen(shop_prices) > 4) {
        got_prices = 1;
        bridge_log("shopPrices: %s\n", shop_prices);
      }
    }
    if (!got_unlock_prices) {
      build_unlock_prices_json(&api, domain, unlock_prices, sizeof(unlock_prices));
      if (strlen(unlock_prices) > 4) {
        got_unlock_prices = 1;
        bridge_log("unlockPrices: %s\n", unlock_prices);
      }
    }

    if (save_mgr_cls && prog_field && serialize) {
      Il2CppObject *inst = get_singleton(&api, save_mgr_cls);
      if (inst) {
        Il2CppObject *prog = NULL;
        Il2CppObject *stats = NULL;
        api.field_get_value(inst, prog_field, &prog);
        if (stats_field) api.field_get_value(inst, stats_field, &stats);

        size_t plen = 0, slen = 0;
        char *pjson = serialize_obj(&api, serialize, serialize_args, prog, &plen);
        char *sjson = stats ? serialize_obj(&api, serialize, serialize_args, stats, &slen) : NULL;

        if (pjson && plen > 2) {
          size_t total = 32 + plen + 12 + (sjson ? slen : 4) + 16 + strlen(shop_prices) + 18 +
                         strlen(unlock_prices) + 4;
          char *payload = malloc(total);
          if (payload) {
            int n = snprintf(payload, total,
                             "{\"progression\":%s,\"stats\":%s,\"shopPrices\":%s,\"unlockPrices\":%s}",
                             pjson, sjson ? sjson : "null", shop_prices, unlock_prices);
            if (n > 0 && ((size_t)n != last_len || !last_payload ||
                          memcmp(payload, last_payload, (size_t)n) != 0)) {
              write_atomic(payload, (size_t)n);
              if (!logged_ready) {
                logged_ready = 1;
                bridge_log("wrote live.json (%d bytes)\n", n);
              }
              free(last_payload);
              last_payload = payload;
              last_len = (size_t)n;
            } else {
              free(payload);
            }
          }
        }
        free(pjson);
        free(sjson);
      }
    }
    api.thread_detach(thread);
    usleep(500000);
  }

  free(last_payload);
  return NULL;
}

__attribute__((constructor)) static void bonkwise_bridge_init(void) {
  if (!is_megabonk_process()) return;
  const char *home = getenv("HOME");
  if (!home || !home[0]) return;
  /* Steam's pressure-vessel mounts the LD_PRELOAD folder read-only, while Megabonk's own Unity folder is always rw. */
  char dir[480];
  snprintf(dir, sizeof(dir), "%s/.config/unity3d/Ved/Megabonk", home);
  mkdir(dir, 0755);
  snprintf(g_out_path, sizeof(g_out_path), "%s/bonkwise-live.json", dir);
  snprintf(g_tmp_path, sizeof(g_tmp_path), "%s/bonkwise-live.json.tmp", dir);
  snprintf(g_log_path, sizeof(g_log_path), "%s/bonkwise-bridge.log", dir);
  unlink(g_log_path);

  g_running = 1;
  pthread_t tid;
  if (pthread_create(&tid, NULL, bridge_thread, NULL) == 0) {
    pthread_detach(tid);
  } else {
    g_running = 0;
  }
}

__attribute__((destructor)) static void bonkwise_bridge_fini(void) {
  g_running = 0;
  if (g_out_path[0]) unlink(g_out_path);
}
