/*
 * Read-only IL2CPP live bridge for Bonkwise (Linux).
 *
 * Load via Steam Launch Options:
 *   LD_PRELOAD=/home/<user>/.config/Bonkwise/bonkwise-bridge.so %command%
 *
 * Every 500ms, reads SaveManager.Instance's live in-memory progression and stats
 * using Unity's exported IL2CPP reflection API (zero hardcoded offsets, read-only)
 * and writes them atomically to ~/.config/Bonkwise/live.json.
 */
#define _GNU_SOURCE
#include <dlfcn.h>
#include <fcntl.h>
#include <pthread.h>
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
typedef const Il2CppType *(*fn_field_get_type)(FieldInfo *);
typedef char *(*fn_type_get_name)(const Il2CppType *);
typedef void (*fn_free)(void *);
typedef void (*fn_field_get_value)(Il2CppObject *, FieldInfo *, void *);
typedef const MethodInfo *(*fn_class_get_method_from_name)(Il2CppClass *, const char *, int);
typedef Il2CppObject *(*fn_runtime_invoke)(const MethodInfo *, void *, void **, Il2CppObject **);
typedef Il2CppThread *(*fn_thread_attach)(Il2CppDomain *);
typedef void (*fn_thread_detach)(Il2CppThread *);
typedef const uint16_t *(*fn_string_chars)(Il2CppString *);
typedef int32_t (*fn_string_length)(Il2CppString *);

typedef struct {
  fn_domain_get domain_get;
  fn_domain_get_assemblies domain_get_assemblies;
  fn_assembly_get_image assembly_get_image;
  fn_class_from_name class_from_name;
  fn_class_get_fields class_get_fields;
  fn_field_get_type field_get_type;
  fn_type_get_name type_get_name;
  fn_free il2cpp_free;
  fn_field_get_value field_get_value;
  fn_class_get_method_from_name class_get_method_from_name;
  fn_runtime_invoke runtime_invoke;
  fn_thread_attach thread_attach;
  fn_thread_detach thread_detach;
  fn_string_chars string_chars;
  fn_string_length string_length;
} Il2CppApi;

static volatile int g_running = 0;
static char g_out_path[512];
static char g_tmp_path[520];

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
  LOAD(field_get_type, il2cpp_field_get_type);
  LOAD(type_get_name, il2cpp_type_get_name);
  LOAD(il2cpp_free, il2cpp_free);
  LOAD(field_get_value, il2cpp_field_get_value);
  LOAD(class_get_method_from_name, il2cpp_class_get_method_from_name);
  LOAD(runtime_invoke, il2cpp_runtime_invoke);
  LOAD(thread_attach, il2cpp_thread_attach);
  LOAD(thread_detach, il2cpp_thread_detach);
  LOAD(string_chars, il2cpp_string_chars);
  LOAD(string_length, il2cpp_string_length);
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

static char *serialize_obj(const Il2CppApi *api, const MethodInfo *serialize, Il2CppObject *obj,
                           size_t *out_len) {
  if (!obj) return NULL;
  void *args[1] = {obj};
  Il2CppObject *exc = NULL;
  Il2CppString *str = api->runtime_invoke(serialize, NULL, args, &exc);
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

static void *bridge_thread(void *arg) {
  (void)arg;
  Il2CppApi api;
  void *ga = NULL;

  /* Wait for Unity to load GameAssembly.so and initialize the IL2CPP domain. */
  while (g_running) {
    ga = dlopen("GameAssembly.so", RTLD_NOLOAD | RTLD_LAZY);
    if (ga && resolve_api(ga, &api)) {
      if (api.domain_get()) break;
    }
    usleep(500000);
  }
  if (!g_running) return NULL;

  Il2CppDomain *domain = api.domain_get();
  Il2CppThread *thread = api.thread_attach(domain);
  if (!thread) return NULL;

  Il2CppClass *save_mgr_cls = NULL;
  const MethodInfo *get_instance = NULL;
  FieldInfo *prog_field = NULL;
  FieldInfo *stats_field = NULL;
  const MethodInfo *serialize = NULL;

  char *last_payload = NULL;
  size_t last_len = 0;

  while (g_running) {
    if (!save_mgr_cls) {
      save_mgr_cls = find_class(&api, domain, "", "SaveManager");
      if (save_mgr_cls) {
        get_instance = api.class_get_method_from_name(save_mgr_cls, "get_Instance", 0);
        void *iter = NULL;
        FieldInfo *f;
        while ((f = api.class_get_fields(save_mgr_cls, &iter)) != NULL) {
          const Il2CppType *t = api.field_get_type(f);
          char *tname = t ? api.type_get_name(t) : NULL;
          if (tname) {
            if (!prog_field && strstr(tname, "ProgressionSaveFile")) prog_field = f;
            if (!stats_field && strstr(tname, "StatsSaveFile")) stats_field = f;
            api.il2cpp_free(tname);
          }
        }
      }
    }
    if (!serialize) {
      Il2CppClass *jc = find_class(&api, domain, "Newtonsoft.Json", "JsonConvert");
      if (jc) serialize = api.class_get_method_from_name(jc, "SerializeObject", 1);
    }

    if (get_instance && prog_field && serialize) {
      Il2CppObject *exc = NULL;
      Il2CppObject *inst = api.runtime_invoke(get_instance, NULL, NULL, &exc);
      if (!exc && inst) {
        Il2CppObject *prog = NULL;
        Il2CppObject *stats = NULL;
        api.field_get_value(inst, prog_field, &prog);
        if (stats_field) api.field_get_value(inst, stats_field, &stats);

        size_t plen = 0, slen = 0;
        char *pjson = serialize_obj(&api, serialize, prog, &plen);
        char *sjson = stats ? serialize_obj(&api, serialize, stats, &slen) : NULL;

        if (pjson && plen > 2) {
          size_t total = 16 + plen + 10 + (sjson ? slen : 4) + 2;
          char *payload = malloc(total);
          if (payload) {
            int n = snprintf(payload, total, "{\"progression\":%s,\"stats\":%s}", pjson,
                             sjson ? sjson : "null");
            if (n > 0 && ((size_t)n != last_len || !last_payload ||
                          memcmp(payload, last_payload, (size_t)n) != 0)) {
              write_atomic(payload, (size_t)n);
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
    usleep(500000);
  }

  free(last_payload);
  api.thread_detach(thread);
  return NULL;
}

__attribute__((constructor)) static void bonkwise_bridge_init(void) {
  if (!is_megabonk_process()) return;
  const char *home = getenv("HOME");
  if (!home || !home[0]) return;
  char dir[480];
  snprintf(dir, sizeof(dir), "%s/.config/Bonkwise", home);
  mkdir(dir, 0755);
  snprintf(g_out_path, sizeof(g_out_path), "%s/live.json", dir);
  snprintf(g_tmp_path, sizeof(g_tmp_path), "%s/live.json.tmp", dir);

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
