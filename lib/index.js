// node_modules/.pnpm/@deepseek-ai+cosmokit@1.9.0/node_modules/@deepseek-ai/cosmokit/lib/index.js
function isNullable(value) {
  return value === null || value === void 0;
}
function isPlainObject(data) {
  return data && typeof data === "object" && !Array.isArray(data);
}
function filterKeys(object, filter) {
  return Object.fromEntries(Object.entries(object).filter(([key, value]) => filter(key, value)));
}
function mapValues(object, transform) {
  return Object.fromEntries(Object.entries(object).map(([key, value]) => [key, transform(value, key)]));
}
function pick(source, keys, forced) {
  if (!keys) return { ...source };
  const result = {};
  for (const key of keys) if (forced || source[key] !== void 0) result[key] = source[key];
  return result;
}
var write = Symbol.for("cosmokit.volatile.write");
function snapshot(value, ancestors = /* @__PURE__ */ new Set()) {
  if (typeof value === "function") throw new TypeError("volatile config cannot contain functions");
  if (value === null || typeof value !== "object") return value;
  if (ancestors.has(value)) throw new TypeError("volatile config cannot contain cycles");
  ancestors.add(value);
  try {
    if (Array.isArray(value)) return Object.freeze(value.map((item) => snapshot(item, ancestors)));
    if (Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null) throw new TypeError("volatile config objects must be plain objects or arrays");
    return Object.freeze(Object.fromEntries(Object.entries(value).map(([key, item]) => [key, snapshot(item, ancestors)])));
  } finally {
    ancestors.delete(value);
  }
}
function createVolatile(value) {
  let current = snapshot(value);
  return Object.freeze({
    get: () => current,
    [write]: (value2) => {
      current = value2;
    }
  });
}
function isVolatile(value) {
  return typeof value === "object" && value !== null && write in value;
}
function is(type, value) {
  if (arguments.length === 1) return (value2) => is(type, value2);
  return type in globalThis && value instanceof globalThis[type] || Object.prototype.toString.call(value).slice(8, -1) === type;
}
function isArrayBufferLike(value) {
  return is("ArrayBuffer", value) || is("SharedArrayBuffer", value);
}
function isArrayBufferSource(value) {
  return isArrayBufferLike(value) || ArrayBuffer.isView(value);
}
var Binary;
(function(Binary2) {
  Binary2.is = isArrayBufferLike;
  Binary2.isSource = isArrayBufferSource;
  function fromSource(source) {
    if (ArrayBuffer.isView(source)) return source.buffer.slice(source.byteOffset, source.byteOffset + source.byteLength);
    else return source;
  }
  Binary2.fromSource = fromSource;
  function toBase64(source) {
    source = fromSource(source);
    if (typeof Buffer !== "undefined") return Buffer.from(source).toString("base64");
    let binary = "";
    const bytes = new Uint8Array(source);
    for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary);
  }
  Binary2.toBase64 = toBase64;
  function fromBase64(source) {
    if (typeof Buffer !== "undefined") return fromSource(Buffer.from(source, "base64"));
    return Uint8Array.from(atob(source), (c) => c.charCodeAt(0));
  }
  Binary2.fromBase64 = fromBase64;
  function toHex(source) {
    source = fromSource(source);
    if (typeof Buffer !== "undefined") return Buffer.from(source).toString("hex");
    return Array.from(new Uint8Array(source), (byte) => byte.toString(16).padStart(2, "0")).join("");
  }
  Binary2.toHex = toHex;
  function fromHex(source) {
    if (typeof Buffer !== "undefined") return fromSource(Buffer.from(source, "hex"));
    const hex = source.length % 2 === 0 ? source : source.slice(0, source.length - 1);
    const buffer = [];
    for (let i = 0; i < hex.length; i += 2) buffer.push(parseInt(`${hex[i]}${hex[i + 1]}`, 16));
    return Uint8Array.from(buffer).buffer;
  }
  Binary2.fromHex = fromHex;
})(Binary || (Binary = {}));
var base64ToArrayBuffer = Binary.fromBase64;
var arrayBufferToBase64 = Binary.toBase64;
var hexToArrayBuffer = Binary.fromHex;
var arrayBufferToHex = Binary.toHex;
function clone(source, refs = /* @__PURE__ */ new Map()) {
  if (!source || typeof source !== "object") return source;
  if (is("Date", source)) return new Date(source.valueOf());
  if (is("RegExp", source)) return new RegExp(source.source, source.flags);
  if (isArrayBufferLike(source)) return source.slice(0);
  if (ArrayBuffer.isView(source)) return source.buffer.slice(source.byteOffset, source.byteOffset + source.byteLength);
  const cached2 = refs.get(source);
  if (cached2) return cached2;
  if (Array.isArray(source)) {
    const result2 = [];
    refs.set(source, result2);
    source.forEach((value, index) => {
      result2[index] = Reflect.apply(clone, null, [value, refs]);
    });
    return result2;
  }
  const result = Object.create(Object.getPrototypeOf(source));
  refs.set(source, result);
  for (const key of Reflect.ownKeys(source)) {
    const descriptor2 = { ...Reflect.getOwnPropertyDescriptor(source, key) };
    if ("value" in descriptor2) descriptor2.value = Reflect.apply(clone, null, [descriptor2.value, refs]);
    Reflect.defineProperty(result, key, descriptor2);
  }
  return result;
}
function deepEqual(a, b, strict) {
  const ancestors = /* @__PURE__ */ new Set();
  function compare(a2, b2) {
    if (a2 === b2) return true;
    if (isVolatile(a2) || isVolatile(b2)) return isVolatile(a2) && isVolatile(b2);
    if (!strict && isNullable(a2) && isNullable(b2)) return true;
    if (typeof a2 !== typeof b2 || typeof a2 !== "object" || !a2 || !b2) return false;
    if (ancestors.has(a2)) return false;
    function check(test, then) {
      return test(a2) ? test(b2) ? then(a2, b2) : false : test(b2) ? false : void 0;
    }
    ancestors.add(a2);
    try {
      return check(Array.isArray, (a3, b3) => {
        if (a3.length !== b3.length) return false;
        for (let index = 0; index < a3.length; index++) if (!compare(a3[index], b3[index])) return false;
        return true;
      }) ?? check(is("Date"), (a3, b3) => a3.valueOf() === b3.valueOf()) ?? check(is("URL"), (a3, b3) => a3.href === b3.href) ?? check(is("RegExp"), (a3, b3) => a3.source === b3.source && a3.flags === b3.flags) ?? check(isArrayBufferLike, (a3, b3) => {
        if (a3.byteLength !== b3.byteLength) return false;
        const viewA = new Uint8Array(a3);
        const viewB = new Uint8Array(b3);
        for (let i = 0; i < viewA.length; i++) if (viewA[i] !== viewB[i]) return false;
        return true;
      }) ?? ((!strict || [a2, b2].every((value) => Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)) && Object.keys({
        ...a2,
        ...b2
      }).every((key) => compare(a2[key], b2[key])));
    } finally {
      ancestors.delete(a2);
    }
  }
  return compare(a, b);
}
var Time;
(function(Time2) {
  Time2.millisecond = 1;
  Time2.second = 1e3;
  Time2.minute = Time2.second * 60;
  Time2.hour = Time2.minute * 60;
  Time2.day = Time2.hour * 24;
  Time2.week = Time2.day * 7;
  let timezoneOffset = (/* @__PURE__ */ new Date()).getTimezoneOffset();
  function setTimezoneOffset(offset) {
    timezoneOffset = offset;
  }
  Time2.setTimezoneOffset = setTimezoneOffset;
  function getTimezoneOffset() {
    return timezoneOffset;
  }
  Time2.getTimezoneOffset = getTimezoneOffset;
  function getDateNumber(date2 = /* @__PURE__ */ new Date(), offset) {
    if (typeof date2 === "number") date2 = new Date(date2);
    if (offset === void 0) offset = timezoneOffset;
    return Math.floor((date2.valueOf() / Time2.minute - offset) / 1440);
  }
  Time2.getDateNumber = getDateNumber;
  function fromDateNumber(value, offset) {
    const date2 = new Date(value * Time2.day);
    if (offset === void 0) offset = timezoneOffset;
    return new Date(+date2 + offset * Time2.minute);
  }
  Time2.fromDateNumber = fromDateNumber;
  const numeric = /\d+(?:\.\d+)?/.source;
  const timeRegExp = new RegExp(`^${[
    "w(?:eek(?:s)?)?",
    "d(?:ay(?:s)?)?",
    "h(?:our(?:s)?)?",
    "m(?:in(?:ute)?(?:s)?)?",
    "s(?:ec(?:ond)?(?:s)?)?"
  ].map((unit) => `(${numeric}${unit})?`).join("")}$`);
  function parseTime(source) {
    const capture = timeRegExp.exec(source);
    if (!capture) return 0;
    return (parseFloat(capture[1]) * Time2.week || 0) + (parseFloat(capture[2]) * Time2.day || 0) + (parseFloat(capture[3]) * Time2.hour || 0) + (parseFloat(capture[4]) * Time2.minute || 0) + (parseFloat(capture[5]) * Time2.second || 0);
  }
  Time2.parseTime = parseTime;
  function parseDate(date2) {
    const parsed = parseTime(date2);
    if (parsed) date2 = Date.now() + parsed;
    else if (/^\d{1,2}(:\d{1,2}){1,2}$/.test(date2)) date2 = `${(/* @__PURE__ */ new Date()).toLocaleDateString()}-${date2}`;
    else if (/^\d{1,2}-\d{1,2}-\d{1,2}(:\d{1,2}){1,2}$/.test(date2)) date2 = `${(/* @__PURE__ */ new Date()).getFullYear()}-${date2}`;
    return date2 ? new Date(date2) : /* @__PURE__ */ new Date();
  }
  Time2.parseDate = parseDate;
  function format(ms) {
    const abs = Math.abs(ms);
    if (abs >= Time2.day - Time2.hour / 2) return Math.round(ms / Time2.day) + "d";
    else if (abs >= Time2.hour - Time2.minute / 2) return Math.round(ms / Time2.hour) + "h";
    else if (abs >= Time2.minute - Time2.second / 2) return Math.round(ms / Time2.minute) + "m";
    else if (abs >= Time2.second) return Math.round(ms / Time2.second) + "s";
    return ms + "ms";
  }
  Time2.format = format;
  function toDigits(source, length = 2) {
    return source.toString().padStart(length, "0");
  }
  Time2.toDigits = toDigits;
  function template(template2, time = /* @__PURE__ */ new Date()) {
    return template2.replace("yyyy", time.getFullYear().toString()).replace("yy", time.getFullYear().toString().slice(2)).replace("MM", toDigits(time.getMonth() + 1)).replace("dd", toDigits(time.getDate())).replace("hh", toDigits(time.getHours())).replace("mm", toDigits(time.getMinutes())).replace("ss", toDigits(time.getSeconds())).replace("SSS", toDigits(time.getMilliseconds(), 3));
  }
  Time2.template = template;
})(Time || (Time = {}));

// node_modules/.pnpm/@deepseek-ai+schemastery@3.19.0/node_modules/@deepseek-ai/schemastery/lib/index.mjs
var kSchema = Symbol.for("schemastery");
var kValidationError = Symbol.for("ValidationError");
globalThis.__schemastery_index__ ??= 0;
globalThis.__schemastery_refs__ = void 0;
var ValidationError = class extends TypeError {
  options;
  name = "ValidationError";
  constructor(message, options) {
    let prefix = "$";
    for (const segment of options.path || []) if (typeof segment === "string") prefix += "." + segment;
    else if (typeof segment === "number") prefix += "[" + segment + "]";
    else if (typeof segment === "symbol") prefix += `[Symbol(${segment.toString()})]`;
    if (prefix.startsWith(".")) prefix = prefix.slice(1);
    super((prefix === "$" ? "" : `${prefix} `) + message);
    this.options = options;
  }
  static is(error) {
    return !!error?.[kValidationError];
  }
};
Object.defineProperty(ValidationError.prototype, kValidationError, { value: true });
var Schema = function(options) {
  const schema = function(data, options2 = {}) {
    return Schema.resolve(data, schema, options2)[0];
  };
  if (options.refs) {
    const refs = mapValues(options.refs, (options2) => new Schema(options2));
    const getRef = (uid) => refs[uid];
    for (const key in refs) {
      const options2 = refs[key];
      options2.sKey = getRef(options2.sKey);
      options2.inner = getRef(options2.inner);
      options2.list = options2.list && options2.list.map(getRef);
      options2.dict = options2.dict && mapValues(options2.dict, getRef);
    }
    return refs[options.uid];
  }
  Object.assign(schema, options);
  if (typeof schema.callback === "string") try {
    schema.callback = new Function("return " + schema.callback)();
  } catch {
  }
  Object.defineProperty(schema, "uid", { value: globalThis.__schemastery_index__++ });
  Object.setPrototypeOf(schema, Schema.prototype);
  schema.meta ||= {};
  schema.toString = schema.toString.bind(schema);
  return schema;
};
Schema.prototype = Object.create(Function.prototype);
Schema.prototype[kSchema] = true;
Object.defineProperty(Schema.prototype, "~standard", { get() {
  return {
    version: 1,
    vendor: "schemastery",
    validate: (value) => {
      try {
        return { value: Schema.resolve(value, this, {})[0] };
      } catch (error) {
        if (ValidationError.is(error)) return { issues: [{
          message: error.message,
          path: error.options.path
        }] };
        throw error;
      }
    }
  };
} });
Schema.ValidationError = ValidationError;
Schema.prototype.toJSON = function toJSON() {
  if (globalThis.__schemastery_refs__) {
    globalThis.__schemastery_refs__[this.uid] ??= JSON.parse(JSON.stringify({ ...this }));
    return this.uid;
  }
  globalThis.__schemastery_refs__ = { [this.uid]: { ...this } };
  globalThis.__schemastery_refs__[this.uid] = JSON.parse(JSON.stringify({ ...this }));
  const result = {
    uid: this.uid,
    refs: globalThis.__schemastery_refs__
  };
  globalThis.__schemastery_refs__ = void 0;
  return result;
};
Schema.prototype.set = function set(key, value) {
  this.dict[key] = value;
  return this;
};
Schema.prototype.push = function push(value) {
  this.list.push(value);
  return this;
};
function mergeDesc(original, messages) {
  const result = typeof original === "string" ? { "": original } : { ...original };
  for (const locale in messages) {
    const value = messages[locale];
    if (value?.$description || value?.$desc) result[locale] = value.$description || value.$desc;
    else if (typeof value === "string") result[locale] = value;
  }
  return result;
}
function getInner(value) {
  return value?.$value ?? value?.$inner;
}
function extractKeys(data) {
  return filterKeys(data ?? {}, (key) => !key.startsWith("$"));
}
Schema.prototype.i18n = function i18n(messages) {
  const schema = Schema(this);
  const desc = mergeDesc(schema.meta.description, messages);
  if (Object.keys(desc).length) schema.meta.description = desc;
  if (schema.dict) schema.dict = mapValues(schema.dict, (inner, key) => {
    return inner.i18n(mapValues(messages, (data) => getInner(data)?.[key] ?? data?.[key]));
  });
  if (schema.list) schema.list = schema.list.map((inner, index) => {
    return inner.i18n(mapValues(messages, (data = {}) => {
      if (Array.isArray(getInner(data))) return getInner(data)[index];
      if (Array.isArray(data)) return data[index];
      return extractKeys(data);
    }));
  });
  if (schema.inner) schema.inner = schema.inner.i18n(mapValues(messages, (data) => {
    if (getInner(data)) return getInner(data);
    return extractKeys(data);
  }));
  if (schema.sKey) schema.sKey = schema.sKey.i18n(mapValues(messages, (data) => data?.$key));
  return schema;
};
Schema.prototype.extra = function extra(key, value) {
  const schema = Schema(this);
  schema.meta = {
    ...schema.meta,
    [key]: value
  };
  return schema;
};
for (const key of [
  "required",
  "disabled",
  "collapse",
  "hidden",
  "loose"
]) Object.assign(Schema.prototype, { [key](value = true) {
  const schema = Schema(this);
  schema.meta = {
    ...schema.meta,
    [key]: value
  };
  return schema;
} });
Schema.prototype.deprecated = function deprecated() {
  const schema = Schema(this);
  schema.meta.badges ||= [];
  schema.meta.badges.push({
    text: "deprecated",
    type: "danger"
  });
  return schema;
};
Schema.prototype.experimental = function experimental() {
  const schema = Schema(this);
  schema.meta.badges ||= [];
  schema.meta.badges.push({
    text: "experimental",
    type: "warning"
  });
  return schema;
};
Schema.prototype.pattern = function pattern(regexp) {
  const schema = Schema(this);
  const pattern2 = pick(regexp, ["source", "flags"]);
  schema.meta = {
    ...schema.meta,
    pattern: pattern2
  };
  return schema;
};
Schema.prototype.simplify = function simplify(value) {
  if (isVolatile(value)) value = value.get();
  if (deepEqual(value, this.meta.default, this.type === "dict")) return null;
  if (isNullable(value)) return value;
  if (this.type === "object" || this.type === "dict") {
    const result = {};
    for (const key in value) {
      const item = (this.type === "object" ? this.dict[key] : this.inner)?.simplify(value[key]);
      if (this.type === "dict" || !isNullable(item)) result[key] = item;
    }
    if (deepEqual(result, this.meta.default, this.type === "dict")) return null;
    return result;
  } else if (this.type === "array" || this.type === "tuple") {
    const result = [];
    value.forEach((value2, index) => {
      const schema = this.type === "array" ? this.inner : this.list[index];
      const item = schema ? schema.simplify(value2) : value2;
      result.push(item);
    });
    return result;
  } else if (this.type === "intersect") {
    const result = {};
    for (const item of this.list) Object.assign(result, item.simplify(value));
    return result;
  } else if (this.type === "union") for (const schema of this.list) try {
    Schema.resolve(value, schema, {});
    return schema.simplify(value);
  } catch {
  }
  return value;
};
Schema.prototype.toString = function toString(inline) {
  return formatters[this.type]?.(this, inline) ?? `Schema<${this.type}>`;
};
Schema.prototype.role = function role(role, extra2) {
  const schema = Schema(this);
  schema.meta = {
    ...schema.meta,
    role,
    extra: extra2
  };
  return schema;
};
for (const key of [
  "default",
  "link",
  "comment",
  "description",
  "max",
  "min",
  "step"
]) Object.assign(Schema.prototype, { [key](value) {
  const schema = Schema(this);
  schema.meta = {
    ...schema.meta,
    [key]: value
  };
  return schema;
} });
Schema.prototype.volatile = function volatile() {
  if (this.meta.volatile) throw new TypeError("volatile schema is already wrapped");
  return this.extra("volatile", true);
};
var resolvers = {};
var checkedVolatile = Symbol("checked-volatile-schema");
function validateVolatileSchema(schema, path2 = [], blocked = false, seen = /* @__PURE__ */ new Map()) {
  const states = seen.get(schema) ?? /* @__PURE__ */ new Set();
  if (states.has(blocked)) return;
  states.add(blocked);
  seen.set(schema, states);
  if (schema.meta?.volatile && blocked) throw new ValidationError("volatile fields require a fixed object path without an enclosing volatile field", { path: path2 });
  const nested = blocked || !!schema.meta?.volatile;
  if (schema.dict) for (const [key, child] of Object.entries(schema.dict)) validateVolatileSchema(child, [...path2, key], nested, seen);
  if (schema.sKey) validateVolatileSchema(schema.sKey, [...path2, "<key>"], true, seen);
  if (schema.inner && (schema.type !== "lazy" || schema.inner[kSchema])) validateVolatileSchema(schema.inner, [...path2, "*"], true, seen);
  if (schema.list) for (let index = 0; index < schema.list.length; index++) validateVolatileSchema(schema.list[index], [...path2, String(index)], true, seen);
}
Schema.extend = function extend(type, resolve2) {
  resolvers[type] = resolve2;
};
Schema.resolve = function resolve(data, schema, options = {}, strict = false) {
  if (!schema) return [data];
  if (!options[checkedVolatile]) {
    validateVolatileSchema(schema, options.path);
    options = {
      ...options,
      [checkedVolatile]: true
    };
  }
  if (schema.meta?.volatile) {
    const inner = Schema(schema);
    inner.meta = {
      ...schema.meta,
      volatile: false
    };
    const [value, adapted] = Schema.resolve(data, inner, options, strict);
    try {
      return [createVolatile(value), adapted];
    } catch (error) {
      throw new ValidationError(error instanceof Error ? error.message : String(error), options);
    }
  }
  if (options.ignore?.(data, schema)) return [data];
  if (isNullable(data) && schema.type !== "lazy") {
    if (schema.meta.required) throw new ValidationError(`missing required value`, options);
    let current = schema;
    let fallback = schema.meta.default;
    while (current?.type === "intersect" && isNullable(fallback)) {
      current = current.list[0];
      fallback = current?.meta.default;
    }
    if (isNullable(fallback)) return [data];
    data = clone(fallback);
  }
  const callback = resolvers[schema.type];
  if (!callback) throw new ValidationError(`unsupported type "${schema.type}"`, options);
  try {
    return callback(data, schema, options, strict);
  } catch (error) {
    if (!schema.meta.loose) throw error;
    return [schema.meta.default];
  }
};
Schema.from = function from(source) {
  if (isNullable(source)) return Schema.any();
  else if ([
    "string",
    "number",
    "boolean"
  ].includes(typeof source)) return Schema.const(source).required();
  else if (source[kSchema]) return source;
  else if (typeof source === "function") switch (source) {
    case String:
      return Schema.string().required();
    case Number:
      return Schema.number().required();
    case Boolean:
      return Schema.boolean().required();
    case Function:
      return Schema.function().required();
    default:
      return Schema.is(source).required();
  }
  else throw new TypeError(`cannot infer schema from ${source}`);
};
Schema.lazy = function lazy(builder) {
  const toJSON2 = () => {
    if (!schema.inner[kSchema]) {
      schema.inner = schema.builder();
      schema.inner.meta = {
        ...schema.meta,
        ...schema.inner.meta
      };
    }
    return schema.inner.toJSON();
  };
  const schema = new Schema({
    type: "lazy",
    builder,
    inner: { toJSON: toJSON2 }
  });
  return schema;
};
Schema.natural = function natural() {
  return Schema.number().step(1).min(0);
};
Schema.percent = function percent() {
  return Schema.number().step(0.01).min(0).max(1).role("slider");
};
Schema.date = function date() {
  return Schema.union([Schema.is(Date), Schema.transform(Schema.string().role("datetime"), (value, options) => {
    const date2 = new Date(value);
    if (isNaN(+date2)) throw new ValidationError(`invalid date "${value}"`, options);
    return date2;
  }, true)]);
};
Schema.regExp = function regExp(flag = "") {
  return Schema.union([Schema.is(RegExp), Schema.transform(Schema.string().role("regexp", { flag }), (value, options) => {
    try {
      return new RegExp(value, flag);
    } catch (e) {
      throw new ValidationError(e.message, options);
    }
  }, true)]);
};
Schema.arrayBuffer = function arrayBuffer(encoding) {
  return Schema.union([
    Schema.is(ArrayBuffer),
    Schema.is(SharedArrayBuffer),
    Schema.transform(Schema.any(), (value, options) => {
      if (Binary.isSource(value)) return Binary.fromSource(value);
      throw new ValidationError(`expected ArrayBufferSource but got ${value}`, options);
    }, true),
    ...encoding ? [Schema.transform(Schema.string(), (value, options) => {
      try {
        return encoding === "base64" ? Binary.fromBase64(value) : Binary.fromHex(value);
      } catch (e) {
        throw new ValidationError(e.message, options);
      }
    }, true)] : []
  ]);
};
Schema.extend("lazy", (data, schema, options, strict) => {
  if (!schema.inner[kSchema]) {
    schema.inner = schema.builder();
    schema.inner.meta = {
      ...schema.meta,
      ...schema.inner.meta
    };
    validateVolatileSchema(schema.inner, options.path, true);
  }
  return Schema.resolve(data, schema.inner, options, strict);
});
Schema.extend("any", (data) => {
  return [data];
});
Schema.extend("never", (data, _, options) => {
  throw new ValidationError(`expected nullable but got ${data}`, options);
});
Schema.extend("const", (data, { value }, options) => {
  if (deepEqual(data, value)) return [value];
  throw new ValidationError(`expected ${value} but got ${data}`, options);
});
function checkWithinRange(data, meta, description, options, skipMin = false) {
  const { max = Infinity, min = -Infinity } = meta;
  if (data > max) throw new ValidationError(`expected ${description} <= ${max} but got ${data}`, options);
  if (data < min && !skipMin) throw new ValidationError(`expected ${description} >= ${min} but got ${data}`, options);
}
Schema.extend("string", (data, { meta }, options) => {
  if (typeof data !== "string") throw new ValidationError(`expected string but got ${data}`, options);
  if (meta.pattern) {
    const regexp = new RegExp(meta.pattern.source, meta.pattern.flags);
    if (!regexp.test(data)) throw new ValidationError(`expect string to match regexp ${regexp}`, options);
  }
  checkWithinRange(data.length, meta, "string length", options);
  return [data];
});
function decimalShift(data, digits) {
  const str = data.toString();
  if (str.includes("e")) return data * Math.pow(10, digits);
  const index = str.indexOf(".");
  if (index === -1) return data * Math.pow(10, digits);
  const frac = str.slice(index + 1);
  const integer = str.slice(0, index);
  if (frac.length <= digits) return +(integer + frac.padEnd(digits, "0"));
  return +(integer + frac.slice(0, digits) + "." + frac.slice(digits));
}
function isMultipleOf(data, min, step) {
  step = Math.abs(step);
  if (!/^\d+\.\d+$/.test(step.toString())) return (data - min) % step === 0;
  const index = step.toString().indexOf(".");
  const digits = step.toString().slice(index + 1).length;
  return Math.abs(decimalShift(data, digits) - decimalShift(min, digits)) % decimalShift(step, digits) === 0;
}
Schema.extend("number", (data, { meta }, options) => {
  if (typeof data !== "number") throw new ValidationError(`expected number but got ${data}`, options);
  checkWithinRange(data, meta, "number", options);
  const { step } = meta;
  if (step && !isMultipleOf(data, meta.min ?? 0, step)) throw new ValidationError(`expected number multiple of ${step} but got ${data}`, options);
  return [data];
});
Schema.extend("boolean", (data, _, options) => {
  if (typeof data === "boolean") return [data];
  throw new ValidationError(`expected boolean but got ${data}`, options);
});
Schema.extend("bitset", (data, { bits, meta }, options) => {
  let value = 0, keys = [];
  if (typeof data === "number") {
    value = data;
    for (const key in bits) if (data & bits[key]) keys.push(key);
  } else if (Array.isArray(data)) {
    keys = data;
    for (const key of keys) {
      if (typeof key !== "string") throw new ValidationError(`expected string but got ${key}`, options);
      if (key in bits) value |= bits[key];
    }
  } else throw new ValidationError(`expected number or array but got ${data}`, options);
  if (value === meta.default) return [value];
  return [value, keys];
});
Schema.extend("function", (data, _, options) => {
  if (typeof data === "function") return [data];
  throw new ValidationError(`expected function but got ${data}`, options);
});
Schema.extend("is", (data, { constructor }, options) => {
  if (typeof constructor === "function") {
    if (data instanceof constructor) return [data];
    throw new ValidationError(`expected ${constructor.name} but got ${data}`, options);
  } else {
    if (isNullable(data)) throw new ValidationError(`expected ${constructor} but got ${data}`, options);
    let prototype = Object.getPrototypeOf(data);
    while (prototype) {
      if (prototype.constructor?.name === constructor) return [data];
      prototype = Object.getPrototypeOf(prototype);
    }
    throw new ValidationError(`expected ${constructor} but got ${data}`, options);
  }
});
function property(data, key, schema, options) {
  try {
    const [value, adapted] = Schema.resolve(data[key], schema, {
      ...options,
      path: [...options.path || [], key]
    });
    if (adapted !== void 0) data[key] = adapted;
    return value;
  } catch (e) {
    if (!options?.autofix) throw e;
    delete data[key];
    return schema.meta.volatile ? createVolatile(schema.meta.default) : schema.meta.default;
  }
}
Schema.extend("array", (data, { inner, meta }, options) => {
  if (!Array.isArray(data)) throw new ValidationError(`expected array but got ${data}`, options);
  checkWithinRange(data.length, meta, "array length", options, !isNullable(inner.meta.default));
  return [data.map((_, index) => property(data, index, inner, options))];
});
Schema.extend("dict", (data, { inner, sKey }, options, strict) => {
  if (!isPlainObject(data)) throw new ValidationError(`expected object but got ${data}`, options);
  const result = {};
  for (const key in data) {
    let rKey;
    try {
      rKey = Schema.resolve(key, sKey, options)[0];
    } catch (error) {
      if (strict) continue;
      throw error;
    }
    result[rKey] = property(data, key, inner, options);
    data[rKey] = data[key];
    if (key !== rKey) delete data[key];
  }
  return [result];
});
Schema.extend("tuple", (data, { list }, options, strict) => {
  if (!Array.isArray(data)) throw new ValidationError(`expected array but got ${data}`, options);
  const result = list.map((inner, index) => property(data, index, inner, options));
  if (strict) return [result];
  result.push(...data.slice(list.length));
  return [result];
});
function merge(result, data) {
  for (const key in data) {
    if (key in result) continue;
    result[key] = data[key];
  }
}
Schema.extend("object", (data, { dict }, options, strict) => {
  if (!isPlainObject(data)) throw new ValidationError(`expected object but got ${data}`, options);
  const result = {};
  for (const key in dict) {
    const value = property(data, key, dict[key], options);
    if (!isNullable(value) || key in data) result[key] = value;
  }
  if (!strict) merge(result, data);
  return [result];
});
Schema.extend("union", (data, { list, toString: toString2 }, options, strict) => {
  const messages = [];
  for (const inner of list) try {
    return Schema.resolve(data, inner, options, strict);
  } catch (error) {
    messages.push(error);
  }
  throw new ValidationError(`expected ${toString2()} but got ${JSON.stringify(data)}`, options);
});
Schema.extend("intersect", (data, { list, toString: toString2 }, options, strict) => {
  if (!list.length) return [data];
  let result;
  for (const inner of list) {
    const value = Schema.resolve(data, inner, options, true)[0];
    if (isNullable(value)) continue;
    if (isNullable(result)) result = value;
    else if (typeof result !== typeof value) throw new ValidationError(`expected ${toString2()} but got ${JSON.stringify(data)}`, options);
    else if (typeof value === "object") merge(result ??= {}, value);
    else if (result !== value) throw new ValidationError(`expected ${toString2()} but got ${JSON.stringify(data)}`, options);
  }
  if (!strict && isPlainObject(data)) merge(result, data);
  return [result];
});
Schema.extend("transform", (data, { inner, callback, preserve }, options) => {
  const [result, adapted = data] = Schema.resolve(data, inner, options, true);
  if (preserve) return [callback(result)];
  else return [callback(result), callback(adapted)];
});
var formatters = {};
function defineMethod(name2, keys, format) {
  formatters[name2] = format;
  Object.assign(Schema, { [name2](...args) {
    const schema = new Schema({ type: name2 });
    keys.forEach((key, index) => {
      switch (key) {
        case "sKey":
          schema.sKey = args[index] ?? Schema.string();
          break;
        case "inner":
          schema.inner = Schema.from(args[index]);
          break;
        case "list":
          schema.list = args[index].map(Schema.from);
          break;
        case "dict":
          schema.dict = mapValues(args[index], Schema.from);
          break;
        case "bits":
          schema.bits = {};
          for (const key2 in args[index]) {
            if (typeof args[index][key2] !== "number") continue;
            schema.bits[key2] = args[index][key2];
          }
          break;
        case "callback": {
          const callback = schema.callback = args[index];
          callback["toJSON"] ||= () => callback.toString();
          break;
        }
        case "constructor": {
          const constructor = schema.constructor = args[index];
          if (typeof constructor === "function") constructor["toJSON"] ||= () => constructor["name"];
          break;
        }
        default:
          schema[key] = args[index];
      }
    });
    if (name2 === "object" || name2 === "dict") schema.meta.default = {};
    else if (name2 === "array" || name2 === "tuple") schema.meta.default = [];
    else if (name2 === "bitset") schema.meta.default = 0;
    return schema;
  } });
}
defineMethod("is", ["constructor"], ({ constructor }) => {
  if (typeof constructor === "function") return constructor.name;
  else return constructor;
});
defineMethod("any", [], () => "any");
defineMethod("never", [], () => "never");
defineMethod("const", ["value"], ({ value }) => typeof value === "string" ? JSON.stringify(value) : value);
defineMethod("string", [], () => "string");
defineMethod("number", [], () => "number");
defineMethod("boolean", [], () => "boolean");
defineMethod("bitset", ["bits"], () => "bitset");
defineMethod("function", [], () => "function");
defineMethod("array", ["inner"], ({ inner }) => `${inner.toString(true)}[]`);
defineMethod("dict", ["inner", "sKey"], ({ inner, sKey }) => `{ [key: ${sKey.toString()}]: ${inner.toString()} }`);
defineMethod("tuple", ["list"], ({ list }) => `[${list.map((inner) => inner.toString()).join(", ")}]`);
defineMethod("object", ["dict"], ({ dict }) => {
  if (Object.keys(dict).length === 0) return "{}";
  return `{ ${Object.entries(dict).map(([key, inner]) => {
    return `${key}${inner.meta.required ? "" : "?"}: ${inner.toString()}`;
  }).join(", ")} }`;
});
defineMethod("union", ["list"], ({ list }, inline) => {
  const result = list.map(({ toString: format }) => format()).join(" | ");
  return inline ? `(${result})` : result;
});
defineMethod("intersect", ["list"], ({ list }) => {
  return `${list.map((inner) => inner.toString(true)).join(" & ")}`;
});
defineMethod("transform", [
  "inner",
  "callback",
  "preserve"
], ({ inner }, isInner) => inner.toString(isInner));

// src/host/pi-ai.ts
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
var LLM_PI_AI_PACKAGE = "@deepseek-ai/dsh-llm-pi-ai";
var PI_AI_PACKAGE = "@earendil-works/pi-ai";
function findUpPackage(start, name2) {
  let dir = start;
  for (; ; ) {
    const candidate = join(dir, "node_modules", name2);
    if (existsSync(join(candidate, "package.json"))) return candidate;
    const parent = dirname(dir);
    if (parent === dir) return void 0;
    dir = parent;
  }
}
function locateLlmPiAi(ctx) {
  const editor = ctx.get("configEditor");
  const packages = ctx.get("pluginPackages");
  if (editor === void 0) throw new Error("configEditor service is unavailable");
  if (packages === void 0) throw new Error("pluginPackages service is unavailable");
  const entry = editor.entries().find((row) => row.options.name === LLM_PI_AI_PACKAGE);
  if (entry === void 0) throw new Error(`no Loader entry runs ${LLM_PI_AI_PACKAGE}`);
  const baseUrl = entry.parent.tree.ctx.baseUrl;
  if (baseUrl === void 0) throw new Error("the llm-pi-ai entry has no resolution base");
  const pkg = packages.packageOf(LLM_PI_AI_PACKAGE, baseUrl);
  if (pkg === void 0) throw new Error(`cannot locate ${LLM_PI_AI_PACKAGE} from ${baseUrl}`);
  return pkg.dir;
}
function locatePiAi(ctx, llmPiAiDir) {
  const parent = pathToFileURL(join(llmPiAiDir, "package.json")).href;
  const viaLookup = ctx.get("pluginPackages")?.packageOf(PI_AI_PACKAGE, parent)?.dir;
  const dir = viaLookup ?? findUpPackage(llmPiAiDir, PI_AI_PACKAGE);
  if (dir === void 0) throw new Error(`cannot locate ${PI_AI_PACKAGE} from ${llmPiAiDir}`);
  return dir;
}
function providersAllFile(piAiDir) {
  const manifest = JSON.parse(readFileSync(join(piAiDir, "package.json"), "utf8"));
  const pattern2 = manifest.exports?.["./providers/*"];
  const target = typeof pattern2 === "string" ? pattern2 : typeof pattern2 === "object" && pattern2 !== null ? pattern2.import ?? pattern2.default : void 0;
  if (typeof target !== "string" || !target.includes("*")) {
    throw new Error(`${PI_AI_PACKAGE} exports no "./providers/*" ESM target`);
  }
  const file = join(piAiDir, target.replace("*", "all"));
  if (!existsSync(file)) throw new Error(`${file} does not exist`);
  return { file, version: manifest.version };
}
var cached = /* @__PURE__ */ new WeakMap();
function loadTemplateCatalog(ctx) {
  const previous = cached.get(ctx);
  if (previous) return previous;
  const task = (async () => {
    const llmDir = locateLlmPiAi(ctx);
    const piDir = locatePiAi(ctx, llmDir);
    const { file, version } = providersAllFile(piDir);
    const mod = await import(pathToFileURL(file).href);
    if (typeof mod.builtinProviders !== "function" || typeof mod.getBuiltinModels !== "function") {
      throw new Error(`${file} does not export builtinProviders/getBuiltinModels`);
    }
    const all = mod;
    const byProvider = /* @__PURE__ */ new Map();
    const anywhere = /* @__PURE__ */ new Map();
    const chatModels = (provider) => {
      try {
        return all.getBuiltinModels(provider).filter((model) => model.type === void 0 || model.type === "chat");
      } catch {
        return [];
      }
    };
    const index = (provider) => {
      let models = byProvider.get(provider);
      if (models === void 0) {
        models = new Map(chatModels(provider).map((model) => [model.id, model]));
        byProvider.set(provider, models);
        for (const model of models.values()) if (!anywhere.has(model.id)) anywhere.set(model.id, model);
      }
      return models;
    };
    return {
      version,
      location: file,
      providers: () => all.builtinProviders().map((provider) => provider.id),
      models: chatModels,
      findModel: (provider, id) => index(provider).get(id),
      findModelByAnyProvider: (id) => {
        if (anywhere.has(id)) return anywhere.get(id);
        for (const provider of all.builtinProviders()) {
          const hit = index(provider.id).get(id);
          if (hit !== void 0) return hit;
        }
        return void 0;
      }
    };
  })().catch((error) => {
    cached.delete(ctx);
    throw error;
  });
  cached.set(ctx, task);
  return task;
}
function resetTemplateCatalog() {
  cached = /* @__PURE__ */ new WeakMap();
}

// src/shared/rpc.ts
var RPC_ENDPOINT = "dsh-models-helper/rpc";
function deriveKeyRef(route) {
  return `${route.toUpperCase().replace(/[^A-Z0-9]+/g, "_")}_API_KEY`;
}
var USAGE_TOTALS_KEY = "modelsHelperUsage";
var USAGE_TURNS_KEY = "modelsHelperTurns";
var MODEL_FIELDS = ["name", "contextWindow", "maxTokens", "input", "reasoningEfforts", "compat"];

// src/shared/cost.ts
function emptyBuckets() {
  return { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
}
function bucketsEqual(left, right) {
  return left.input === right.input && left.output === right.output && left.cacheRead === right.cacheRead && left.cacheWrite === right.cacheWrite;
}
function normalizePrice(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return void 0;
  const raw = value;
  const input = nonNegative(raw.input);
  const output = nonNegative(raw.output);
  if (input === void 0 || output === void 0) return void 0;
  const price = { input, output };
  const cacheRead = nonNegative(raw.cacheRead);
  const cacheWrite = nonNegative(raw.cacheWrite);
  if (cacheRead !== void 0) price.cacheRead = cacheRead;
  if (cacheWrite !== void 0) price.cacheWrite = cacheWrite;
  const tiers = normalizeTiers(raw.tiers);
  if (tiers !== void 0 && tiers.length > 0) price.tiers = tiers;
  return price;
}
function normalizeTiers(value) {
  if (!Array.isArray(value)) return void 0;
  const tiers = [];
  for (const entry of value) {
    if (entry === null || typeof entry !== "object") continue;
    const raw = entry;
    const inputTokensAbove = nonNegative(raw.inputTokensAbove);
    const input = nonNegative(raw.input);
    const output = nonNegative(raw.output);
    if (inputTokensAbove === void 0 || input === void 0 || output === void 0) continue;
    const tier = { inputTokensAbove, input, output };
    const cacheRead = nonNegative(raw.cacheRead);
    const cacheWrite = nonNegative(raw.cacheWrite);
    if (cacheRead !== void 0) tier.cacheRead = cacheRead;
    if (cacheWrite !== void 0) tier.cacheWrite = cacheWrite;
    tiers.push(tier);
  }
  return tiers.sort((left, right) => left.inputTokensAbove - right.inputTokensAbove);
}
function nonNegative(value) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : void 0;
}

// src/host/usage-math.ts
function negateBuckets(buckets) {
  return {
    input: -buckets.input,
    output: -buckets.output,
    cacheRead: -buckets.cacheRead,
    cacheWrite: -buckets.cacheWrite
  };
}
function applyDelta(routes, provider, model, delta) {
  const models = routes[provider] ?? {};
  const current = models[model] ?? emptyBuckets();
  const next = {
    input: current.input + delta.input,
    output: current.output + delta.output,
    cacheRead: current.cacheRead + delta.cacheRead,
    cacheWrite: current.cacheWrite + delta.cacheWrite
  };
  if (next.input === 0 && next.output === 0 && next.cacheRead === 0 && next.cacheWrite === 0) {
    const { [model]: _droppedModel, ...remainingModels } = models;
    if (Object.keys(remainingModels).length === 0) {
      const { [provider]: _droppedProvider, ...remainingProviders } = routes;
      return remainingProviders;
    }
    return { ...routes, [provider]: remainingModels };
  }
  return { ...routes, [provider]: { ...models, [model]: next } };
}

// src/host/usage.ts
function emptyUsageTotals() {
  return { totals: {} };
}
function emptyUsageTurns() {
  return { turns: {} };
}
function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function count(value) {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : void 0;
}
function streamUsage(stream) {
  if (!Array.isArray(stream)) return void 0;
  for (let index = stream.length - 1; index >= 0; index -= 1) {
    const record = stream[index];
    if (!isRecord(record) || record.type !== "chunk" || !isRecord(record.chunk)) continue;
    if (record.chunk.type === "usage") return bucketsOfUsage(record.chunk.usage);
  }
  return void 0;
}
function bucketsOfUsage(usage) {
  if (!isRecord(usage)) return void 0;
  const input = count(usage.inputTokens);
  const output = count(usage.outputTokens);
  if (input === void 0 || output === void 0) return void 0;
  return {
    input,
    output,
    cacheRead: count(usage.cacheReadTokens) ?? 0,
    cacheWrite: count(usage.cacheWriteTokens) ?? 0
  };
}
function persistedBuckets(value) {
  if (!isRecord(value)) return void 0;
  const input = count(value.input);
  const output = count(value.output);
  const cacheRead = count(value.cacheRead);
  const cacheWrite = count(value.cacheWrite);
  if (input === void 0 || output === void 0 || cacheRead === void 0 || cacheWrite === void 0) return void 0;
  return { input, output, cacheRead, cacheWrite };
}
function routeOf(value) {
  if (!isRecord(value)) return void 0;
  const provider = value.provider;
  const model = value.model;
  return typeof provider === "string" && provider.length > 0 && typeof model === "string" && model.length > 0 ? { provider, model } : void 0;
}
function routeOfMessage(message) {
  return isRecord(message) ? routeOf(message.source) : void 0;
}
function prepare(state, event) {
  if (event.type === "llm/retry-started") {
    const data2 = isRecord(event.data) ? event.data : {};
    const last2 = state.last;
    return last2 !== void 0 && last2.turn === data2.turn && last2.step === data2.step ? { state: { ...state, last: void 0 } } : { state };
  }
  if (event.type === "request/context") {
    const route2 = routeOf(event.data);
    if (route2 === void 0) return { state };
    return state.route?.provider === route2.provider && state.route.model === route2.model ? { state } : { state: { ...state, route: route2 } };
  }
  if (event.type !== "assistant/message" && event.type !== "assistant/attempt") return { state };
  const data = isRecord(event.data) ? event.data : {};
  const turn = count(data.turn);
  if (turn === void 0) return { state };
  const step = count(data.step) ?? 0;
  const buckets = bucketsOfUsage(data.usage) ?? streamUsage(data.stream);
  if (buckets === void 0) return { state };
  const route = (event.type === "assistant/message" ? routeOfMessage(data.message) : void 0) ?? state.route;
  const last = {
    turn,
    step,
    provider: route?.provider ?? "unknown",
    model: route?.model ?? "unknown",
    buckets
  };
  return { state, sample: { last, route: route ?? { provider: last.provider, model: last.model } } };
}
function foldUsageTotals(state, event) {
  const prepared = prepare(state, event);
  const before = prepared.state;
  const sample = prepared.sample;
  if (sample === void 0) return before;
  const previous = before.last;
  const sameSlot = previous !== void 0 && previous.turn === sample.last.turn && previous.step === sample.last.step;
  if (sameSlot && previous.provider === sample.last.provider && previous.model === sample.last.model && bucketsEqual(previous.buckets, sample.last.buckets)) {
    return state;
  }
  let totals = before.totals;
  if (sameSlot) totals = applyDelta(totals, previous.provider, previous.model, negateBuckets(previous.buckets));
  totals = applyDelta(totals, sample.last.provider, sample.last.model, sample.last.buckets);
  return { ...before, totals, last: sample.last, route: sample.route };
}
function foldUsageTurns(state, event) {
  const prepared = prepare(state, event);
  const before = prepared.state;
  const sample = prepared.sample;
  if (sample === void 0) return before;
  const previous = before.last;
  const sameSlot = previous !== void 0 && previous.turn === sample.last.turn && previous.step === sample.last.step;
  if (sameSlot && previous.provider === sample.last.provider && previous.model === sample.last.model && bucketsEqual(previous.buckets, sample.last.buckets)) {
    return state;
  }
  let turns = before.turns;
  if (sameSlot) {
    turns = applyTurnDelta(turns, previous.turn, previous.provider, previous.model, negateBuckets(previous.buckets));
  }
  turns = applyTurnDelta(turns, sample.last.turn, sample.last.provider, sample.last.model, sample.last.buckets);
  return { ...before, turns, last: sample.last, route: sample.route };
}
function applyTurnDelta(turns, turn, provider, model, delta) {
  const key = String(turn);
  const next = applyDelta(turns[key] ?? {}, provider, model, delta);
  if (Object.keys(next).length === 0) {
    const { [key]: _removed, ...rest } = turns;
    return rest;
  }
  return { ...turns, [key]: next };
}
function sanitizeRoutes(value) {
  if (!isRecord(value)) return {};
  const routes = {};
  for (const [provider, models] of Object.entries(value)) {
    if (provider.length === 0 || !isRecord(models)) continue;
    const bucketMap = {};
    for (const [model, buckets] of Object.entries(models)) {
      if (model.length === 0) continue;
      const normalized = persistedBuckets(buckets);
      if (normalized !== void 0) bucketMap[model] = normalized;
    }
    if (Object.keys(bucketMap).length > 0) routes[provider] = bucketMap;
  }
  return routes;
}
function sanitizeLast(value) {
  if (!isRecord(value)) return void 0;
  const turn = count(value.turn);
  const step = count(value.step);
  const buckets = persistedBuckets(value.buckets);
  if (turn === void 0 || step === void 0 || buckets === void 0) return void 0;
  if (typeof value.provider !== "string" || typeof value.model !== "string") return void 0;
  return { turn, step, provider: value.provider, model: value.model, buckets };
}
function sanitizeCommon(value, state) {
  const last = sanitizeLast(value.last);
  if (last !== void 0) state.last = last;
  const route = routeOf(value.route);
  if (route !== void 0) state.route = route;
}
function parseUsageTotals(value) {
  if (!isRecord(value)) throw new TypeError("models-helper: usage totals must be an object");
  const state = { totals: sanitizeRoutes(value.totals) };
  sanitizeCommon(value, state);
  return state;
}
function parseUsageTurns(value) {
  if (!isRecord(value)) throw new TypeError("models-helper: usage turns must be an object");
  const turns = {};
  if (isRecord(value.turns)) {
    for (const [turn, routes] of Object.entries(value.turns)) {
      if (!/^\d+$/.test(turn)) continue;
      const sanitized = sanitizeRoutes(routes);
      if (Object.keys(sanitized).length > 0) turns[turn] = sanitized;
    }
  }
  const state = { turns };
  sanitizeCommon(value, state);
  return state;
}
var usageTotalsProjection = {
  key: USAGE_TOTALS_KEY,
  stateVersion: 1,
  stateSchema: { parse: parseUsageTotals },
  init: () => emptyUsageTotals(),
  apply: foldUsageTotals,
  wire: {
    viewSchema: { parse: parseUsageTotals },
    view: (state) => state
  }
};
var usageTurnsProjection = {
  key: USAGE_TURNS_KEY,
  stateVersion: 1,
  stateSchema: { parse: parseUsageTurns },
  init: () => emptyUsageTurns(),
  apply: foldUsageTurns,
  wire: {
    viewSchema: { parse: parseUsageTurns },
    view: (state) => state,
    summary: false
  }
};

// src/host/state.ts
import { link, mkdir as mkdir3, readFile as readFile3, unlink, writeFile as writeFile3 } from "node:fs/promises";
import { join as join4 } from "node:path";
import { createHash, randomUUID } from "node:crypto";

// src/host/store.ts
import { mkdir as mkdir2, readFile as readFile2, stat as stat2, writeFile as writeFile2 } from "node:fs/promises";
import { dirname as dirname3, join as join3 } from "node:path";

// src/host/replace-file.ts
import { rename } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
var transient = /* @__PURE__ */ new Set(["EPERM", "EACCES", "EBUSY"]);
async function replaceFile(temp, path2, platform = process.platform) {
  for (let attempt = 0; ; attempt++) {
    try {
      await rename(temp, path2);
      return;
    } catch (error) {
      const code = error?.code;
      if (platform !== "win32" || attempt >= 4 || !code || !transient.has(code)) throw error;
      await delay(15 * (attempt + 1));
    }
  }
}

// src/host/domain.ts
var LLM_PI_AI_NS = "llm-pi-ai";
var OFFERED_COMPAT = {
  "openai-completions": [
    "supportsStore",
    "supportsDeveloperRole",
    "supportsReasoningEffort",
    "supportsUsageInStreaming",
    "supportsFinishReason",
    "maxTokensField",
    "requiresToolResultName",
    "requiresAssistantAfterToolResult",
    "requiresNonNullAssistantContent",
    "requiresToolsWithToolHistory",
    "requiresThinkingAsText",
    "requiresReasoningContentOnAssistantMessages",
    "thinkingFormat",
    "chatTemplateKwargs",
    "chatTemplateArgs",
    "supportsThinkingTokenBudget",
    "thinkingTokenBudgetField",
    "vllmPriority",
    "supportsStrictMode",
    "cacheControlFormat",
    "promptCacheKeyMode",
    "supportsLongCacheRetention"
  ],
  "openai-responses": [
    "supportsDeveloperRole",
    "supportsMaxOutputTokens",
    "supportsStrictMode",
    "promptCacheKeyMode",
    "supportsLongCacheRetention"
  ],
  "anthropic-messages": [
    "supportsEagerToolInputStreaming",
    "supportsLongCacheRetention",
    "supportsCacheControlOnTools",
    "supportsTemperature",
    "forceAdaptiveThinking",
    "allowEmptySignature",
    "supportsStrictTools",
    "supportsMessageThreads",
    "supportsMidConvoSystemMessages",
    "supportsMidConvoToolChanges"
  ],
  "google-generative-ai": ["supportsStrictMode"]
};
var THINKING_LEVELS = ["off", "minimal", "low", "medium", "high", "xhigh", "max"];
var GEMINI_LEVELS = ["minimal", "low", "medium", "high"];
function modelFieldsOf(raw) {
  if (raw === void 0) return {};
  const out = {};
  if (typeof raw.name === "string") out.name = raw.name;
  if (typeof raw.contextWindow === "number") out.contextWindow = raw.contextWindow;
  if (typeof raw.maxTokens === "number") out.maxTokens = raw.maxTokens;
  if (Array.isArray(raw.input)) {
    const input = raw.input.filter((kind) => kind === "text" || kind === "image");
    if (input.length > 0) out.input = input;
  }
  if (raw.reasoningEfforts === false) out.reasoningEfforts = false;
  else if (raw.reasoningEfforts !== void 0 && typeof raw.reasoningEfforts === "object" && raw.reasoningEfforts !== null) {
    const efforts = {};
    for (const [level, value] of Object.entries(raw.reasoningEfforts)) {
      if (value === null || typeof value === "string") efforts[level] = value;
    }
    if (Object.keys(efforts).length > 0) out.reasoningEfforts = efforts;
  }
  if (raw.compat !== void 0 && typeof raw.compat === "object" && raw.compat !== null && Object.keys(raw.compat).length > 0) {
    out.compat = raw.compat;
  }
  return out;
}
function definedFields(fields, only) {
  const out = {};
  const keys = only ?? Object.keys(fields);
  for (const key of keys) {
    const value = fields[key];
    if (value === void 0) continue;
    out[key] = value;
  }
  return out;
}
function lockKey(model, field) {
  return `${model}/${field}`;
}

// src/host/cache.ts
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { dirname as dirname2, join as join2 } from "node:path";

// src/host/util.ts
function deepEqual2(a, b) {
  if (a === b) return true;
  if (typeof a !== typeof b) return false;
  if (a === null || b === null || typeof a !== "object" || typeof b !== "object") return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((value, index) => deepEqual2(value, b[index]));
  }
  const left = a;
  const right = b;
  const keys = Object.keys(left);
  if (keys.length !== Object.keys(right).length) return false;
  return keys.every((key) => Object.hasOwn(right, key) && deepEqual2(left[key], right[key]));
}
function cloneJson(value) {
  return value === void 0 ? value : JSON.parse(JSON.stringify(value));
}
function errorText(error) {
  return error instanceof Error ? error.message : String(error);
}
function iso(ms) {
  return new Date(ms).toISOString();
}

// src/host/cache.ts
var inflight = /* @__PURE__ */ new Map();
function metaPath(file) {
  return `${file}.meta.json`;
}
async function readMeta(file) {
  try {
    return JSON.parse(await readFile(metaPath(file), "utf8"));
  } catch {
    return {};
  }
}
async function writeMeta(file, meta) {
  await mkdir(dirname2(file), { recursive: true });
  const temp = `${metaPath(file)}.${process.pid}.tmp`;
  await writeFile(temp, `${JSON.stringify(meta)}
`, "utf8");
  await replaceFile(temp, metaPath(file));
}
async function readCachedBody(file) {
  try {
    const [text, meta, info] = await Promise.all([readFile(file, "utf8"), readMeta(file), stat(file)]);
    return { text, fetchedAt: meta.fetchedAt ?? info.mtimeMs };
  } catch {
    return void 0;
  }
}
async function cachedFetch(dir, name2, url, maxAgeMs, force = false, signal) {
  const file = join2(dir, name2);
  const meta = await readMeta(file);
  if (!force) {
    const cached2 = await readCachedBody(file);
    if (cached2 !== void 0 && Date.now() - cached2.fetchedAt < maxAgeMs) {
      return { ...cached2, online: false };
    }
  }
  const pending = inflight.get(file);
  if (pending !== void 0) return pending;
  const task = (async () => {
    try {
      const headers = { accept: "application/json", "user-agent": "dsh-models-helper" };
      if (meta.etag !== void 0) headers["if-none-match"] = meta.etag;
      if (meta.lastModified !== void 0) headers["if-modified-since"] = meta.lastModified;
      const response = await fetch(url, {
        redirect: "error",
        headers,
        signal: AbortSignal.any([AbortSignal.timeout(6e4), ...signal ? [signal] : []])
      });
      if (response.status === 304) {
        const cached2 = await readCachedBody(file);
        if (cached2 === void 0) throw new Error(`GET ${url}: 304 without a cached copy`);
        await writeMeta(file, { ...meta, checkedAt: Date.now(), lastError: void 0 });
        return { text: cached2.text, fetchedAt: cached2.fetchedAt, online: true };
      }
      if (!response.ok) throw new Error(`GET ${url} failed: HTTP ${response.status}`);
      const text = await response.text();
      signal?.throwIfAborted();
      if (response.status !== 200 || /rel="?next/i.test(response.headers.get("link") ?? "")) throw new Error("incomplete");
      if (/no-store/i.test(response.headers.get("cache-control") ?? "")) {
        return { text, fetchedAt: Date.now(), online: true };
      }
      await mkdir(dirname2(file), { recursive: true });
      const temp = `${file}.${process.pid}.tmp`;
      await writeFile(temp, text, "utf8");
      await replaceFile(temp, file);
      const now = Date.now();
      await writeMeta(file, {
        fetchedAt: now,
        checkedAt: now,
        ...response.headers.get("etag") === null ? {} : { etag: response.headers.get("etag") },
        ...response.headers.get("last-modified") === null ? {} : { lastModified: response.headers.get("last-modified") },
        lastError: void 0
      });
      return { text, fetchedAt: now, online: true };
    } catch (error) {
      signal?.throwIfAborted();
      const reason = error instanceof Error ? error.message : String(error);
      const cached2 = await readCachedBody(file);
      if (cached2 === void 0) throw error;
      await writeMeta(file, { ...meta, lastError: reason });
      return { ...cached2, online: false, staleReason: reason };
    }
  })().finally(() => {
    inflight.delete(file);
  });
  inflight.set(file, task);
  return task;
}
async function readCacheEntry(dir, name2) {
  const file = join2(dir, name2);
  const meta = await readMeta(file);
  try {
    const info = await stat(file);
    return {
      ...meta.fetchedAt === void 0 ? {} : { fetchedAt: iso(meta.fetchedAt) },
      ...meta.checkedAt === void 0 ? {} : { checkedAt: iso(meta.checkedAt) },
      ...meta.lastError === void 0 ? {} : { staleReason: meta.lastError },
      size: info.size
    };
  } catch {
    return meta.lastError === void 0 ? {} : { staleReason: meta.lastError };
  }
}

// src/host/store.ts
function legacyDir(ctx) {
  const home = ctx.get("profileContext")?.home;
  if (home === void 0) throw new Error("profileContext service is unavailable");
  return `${home}/integrations/dsh-models-helper`;
}
function dataDir(ctx) {
  const name2 = ctx.get("profileContext")?.name;
  if (!name2) throw new Error("profile name unavailable");
  return join3(legacyDir(ctx), "profiles", Buffer.from(name2).toString("hex"));
}
function cacheDir(ctx) {
  return join3(dataDir(ctx), "cache");
}
function descriptor(ctx, ns) {
  return ctx.get("settings")?.describe().find((row) => row.ns === ns);
}
function llmDescriptor(ctx) {
  return descriptor(ctx, LLM_PI_AI_NS);
}
function selfNamespace(ctx) {
  return ctx.fiber.entry?.options.id;
}
function bindingsRecord(ctx) {
  const ns = selfNamespace(ctx);
  if (ns === void 0) return {};
  const value = descriptor(ctx, ns)?.value;
  const raw = value?.bindings;
  if (raw === void 0 || raw === null || typeof raw !== "object") return {};
  const out = {};
  for (const [route, entry] of Object.entries(raw)) {
    const binding = normalizeBinding(route, entry);
    if (binding !== void 0) out[route] = binding;
  }
  return out;
}
function readBindings(ctx) {
  return bindingsRecord(ctx);
}
function normalizeBinding(route, value) {
  if (value === null || typeof value !== "object") return void 0;
  const raw = value;
  const source = raw.source;
  if (source === void 0 || typeof source !== "object") return void 0;
  if (source.kind !== "models-dev" && source.kind !== "openrouter") return void 0;
  if (source.kind === "models-dev" && typeof source.provider !== "string") return void 0;
  if (typeof raw.template !== "string" || typeof raw.api !== "string" || typeof raw.baseURL !== "string") return void 0;
  return {
    route,
    ...typeof raw.instanceId === "string" ? { instanceId: raw.instanceId } : {},
    source: source.kind === "openrouter" ? { kind: "openrouter" } : { kind: "models-dev", provider: source.provider },
    template: raw.template,
    api: raw.api,
    baseURL: raw.baseURL,
    autoIncludeNew: raw.autoIncludeNew === true,
    ...raw.lastSync === void 0 ? {} : { lastSync: raw.lastSync },
    locks: Array.isArray(raw.locks) ? raw.locks.filter((lock) => typeof lock === "string") : [],
    priceOverrides: raw.priceOverrides !== void 0 && typeof raw.priceOverrides === "object" && raw.priceOverrides !== null ? raw.priceOverrides : {}
  };
}
async function writeBinding(ctx, binding, expectedRevision) {
  const settings = ctx.get("settings");
  const ns = selfNamespace(ctx);
  if (settings === void 0 || ns === void 0) throw new Error("the plugin settings namespace is unavailable");
  const read = () => descriptor(ctx, ns)?.user?.bindings?.[binding.route];
  const before = read();
  let lastError;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      if (attempt && !deepEqual2(before, read())) throw lastError;
      const revision = expectedRevision ?? descriptor(ctx, ns)?.revision;
      await settings.mutate(ns, [{ op: "set", path: ["bindings", binding.route], value: { ...before, ...binding } }], revision);
      return;
    } catch (error) {
      lastError = error;
      if (expectedRevision !== void 0 || !/changed since it was read/.test(error instanceof Error ? error.message : String(error))) throw error;
    }
  }
  throw lastError;
}
function readPriceOverrides(ctx) {
  const ns = selfNamespace(ctx);
  if (ns === void 0) return {};
  const value = descriptor(ctx, ns)?.value;
  const raw = value?.priceOverrides;
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out = {};
  for (const [route, models] of Object.entries(raw)) {
    if (models === null || typeof models !== "object" || Array.isArray(models)) continue;
    const perModel = {};
    for (const [model, price] of Object.entries(models)) {
      const normalized = normalizePrice(price);
      if (normalized !== void 0) perModel[model] = normalized;
    }
    if (Object.keys(perModel).length > 0) out[route] = perModel;
  }
  return out;
}
async function writePriceOverride(ctx, route, model, price) {
  const settings = ctx.get("settings");
  const ns = selfNamespace(ctx);
  if (settings === void 0 || ns === void 0) throw new Error("the plugin settings namespace is unavailable");
  const remaining = { ...readPriceOverrides(ctx)[route] ?? {} };
  delete remaining[model];
  const op = price === null ? Object.keys(remaining).length === 0 ? { op: "unset", path: ["priceOverrides", route] } : { op: "unset", path: ["priceOverrides", route, model] } : { op: "set", path: ["priceOverrides", route, model], value: price };
  await settings.mutate(ns, [op], descriptor(ctx, ns)?.revision);
}
var writeChains = /* @__PURE__ */ new Map();
async function readJson(path2, fallback, strict = false) {
  try {
    return JSON.parse(await readFile2(path2, "utf8"));
  } catch (error) {
    if (strict && error.code !== "ENOENT") throw error;
    return fallback;
  }
}
async function writeJson(path2, value) {
  const previous = writeChains.get(path2) ?? Promise.resolve();
  const next = previous.then(async () => {
    await mkdir2(dirname3(path2), { recursive: true });
    const temp = `${path2}.${process.pid}.tmp`;
    await writeFile2(temp, `${JSON.stringify(value)}
`, { mode: 384 });
    await replaceFile(temp, path2);
  });
  writeChains.set(path2, next.catch(() => void 0));
  await next;
}
function snapshotPath(ctx) {
  return join3(dataDir(ctx), "snapshots.json");
}
function pricesPath(ctx) {
  return join3(dataDir(ctx), "prices.json");
}
async function readSnapshotFile(ctx) {
  return readJson(snapshotPath(ctx), { routes: {} });
}
async function writeSnapshotFile(ctx, file) {
  await writeJson(snapshotPath(ctx), file);
}
async function readPriceFile(ctx, strict = false) {
  return readJson(pricesPath(ctx), { routes: {} }, strict);
}
async function writePriceFile(ctx, file) {
  await writeJson(pricesPath(ctx), file);
}
async function readCacheStatus(ctx) {
  const dir = cacheDir(ctx);
  const [modelsDev, openrouter] = await Promise.all([
    readCacheEntry(dir, "models-dev.json"),
    readCacheEntry(dir, "openrouter-models.json")
  ]);
  return { modelsDev, openrouter };
}

// src/host/rpc.ts
var RpcError = class extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.code = code;
    this.details = details;
    this.name = "RpcError";
  }
};
function failure(error) {
  if (error instanceof RpcError) return { code: error.code, message: error.message, details: error.details };
  return { code: "models-helper/internal", message: "Host operation failed", details: {} };
}
function respond(rpcId, result) {
  return new Response(JSON.stringify({ type: "server-response", rpcId, result }), {
    status: 200,
    headers: { "content-type": "application/json" }
  });
}
function registerRpc(connection, handlers, logger) {
  return connection.fetch.register({
    path: `/api/${RPC_ENDPOINT}`,
    methods: ["POST"],
    requestBody: "buffered",
    async fetch(request) {
      let envelope;
      try {
        envelope = await request.json();
      } catch {
        return new Response("invalid JSON", { status: 400 });
      }
      if (!envelope || envelope.type !== "client-request" || typeof envelope.rpcId !== "string") {
        return new Response("invalid envelope", { status: 400 });
      }
      const rpcId = envelope.rpcId;
      const payload = envelope.payload;
      const method = payload?.method;
      if (typeof method !== "string" || !Object.hasOwn(handlers, method)) {
        return respond(rpcId, { ok: false, error: { code: "models-helper/unknown-method", message: "unknown method", details: {} } });
      }
      const args = typeof payload?.args === "object" && payload.args !== null ? payload.args : {};
      try {
        request.signal.throwIfAborted();
        const handler = handlers[method];
        const value = await handler(args, request.signal);
        return respond(rpcId, { ok: true, value: value ?? null });
      } catch (error) {
        if (request.signal.aborted) throw request.signal.reason;
        if (!(error instanceof RpcError)) logger.warn("models-helper: %s failed", method);
        return respond(rpcId, { ok: false, error: failure(error) });
      }
    }
  });
}

// src/host/state.ts
function digest(value) {
  return createHash("sha256").update(JSON.stringify(value, (_, part) => part && typeof part === "object" && !Array.isArray(part) ? Object.fromEntries(Object.keys(part).sort().map((k) => [k, part[k]])) : part)).digest("hex");
}
function invalid() {
  throw new RpcError("models-helper/bad-request", "参数无效");
}
function stale() {
  throw new RpcError("models-helper/revision", "配置或授权已变化，请重新检查");
}
function safeId(value) {
  return typeof value === "string" && value.length > 0 && value.length <= 500 && !Object.hasOwn(Object.prototype, value) && !/[\x00-\x1f]/.test(value);
}
function settingsView(ctx) {
  const ns = selfNamespace(ctx);
  const row = ns && descriptor(ctx, ns);
  if (!row || !ns) throw new RpcError("models-helper/unavailable", "插件设置不可用");
  const raw = row.value.sync ?? {};
  if (raw.version !== void 0 && raw.version !== 1) invalid();
  const config = {
    version: 1,
    groups: [],
    enabled: false,
    intervalHours: 24,
    migrated: false,
    ...structuredClone(raw)
  };
  if (!Array.isArray(config.groups) || !Number.isInteger(config.intervalHours) || config.intervalHours < 1 || config.intervalHours > 720 || typeof config.enabled !== "boolean") invalid();
  const routes = /* @__PURE__ */ new Set();
  for (const group of config.groups) {
    if (!safeId(group.groupId) || !safeId(group.generation) || !Array.isArray(group.members)) invalid();
    for (const member of group.members) {
      if (!safeId(member.routeId) || routes.has(member.routeId)) invalid();
      routes.add(member.routeId);
    }
  }
  return { ns, config, revision: row.revision, llmRevision: llmDescriptor(ctx)?.revision ?? -1 };
}
function checkVersion(ctx, expected) {
  const view = settingsView(ctx);
  if (view.revision !== expected.revision || view.llmRevision !== expected.llmRevision) stale();
  return view;
}
function checkReviewedVersion(ctx, { revision, llmRevision }) {
  if (revision === void 0 && llmRevision === void 0) return;
  if (revision === void 0 || llmRevision === void 0) invalid();
  return checkVersion(ctx, { revision, llmRevision });
}
function groupFor(config, route) {
  return config.groups.find((group) => group.members.some((member) => member.routeId === route));
}
function emptyRoute(identity) {
  return { epoch: randomUUID(), identity, owned: {}, configured: [], deleted: [], seen: {}, pending: [] };
}
async function readState(ctx) {
  try {
    const state = JSON.parse(await readFile3(join4(dataDir(ctx), "state.json"), "utf8"));
    if (state.version !== 1 || !state.routes || !Array.isArray(state.history) || !state.timers || !state.verifiers || !Array.isArray(state.detached)) invalid();
    for (const route of Object.values(state.routes)) {
      if (!route.epoch || !route.identity || !route.owned || !route.seen || !Array.isArray(route.configured) || !Array.isArray(route.deleted) || !Array.isArray(route.pending)) invalid();
      const review = route.review;
      if (review !== void 0 && (!review || !safeId(review.observation) || !safeId(review.sourceScope) || !safeId(review.validatedAt) || !review.models || typeof review.models !== "object" || Array.isArray(review.models) || !Object.entries(review.models).every(([id, fields]) => safeId(id) && (fields === null || typeof fields === "object" && !Array.isArray(fields))))) invalid();
    }
    if (!state.history.every((batch) => safeId(batch.batchId) && Array.isArray(batch.items))) invalid();
    if (state.pendingUnbind) {
      const { before, generation } = state.pendingUnbind;
      if (!state.verifiers[generation] && digest(settingsView(ctx).config) === before) state.authority = before;
      delete state.pendingUnbind;
    }
    return state;
  } catch (error) {
    if (error.code !== "ENOENT") throw new RpcError("models-helper/unavailable", "本地数据不可用，请检查数据版本");
    return { version: 1, routes: {}, detached: [], history: [], timers: {}, verifiers: {} };
  }
}
function saveState(ctx, state) {
  return writeJson(join4(dataDir(ctx), "state.json"), state);
}
async function lease(ctx, name2) {
  const dir = dataDir(ctx);
  await mkdir3(dir, { recursive: true });
  const file = join4(dir, name2 + ".lock");
  const token = process.pid + "-" + randomUUID();
  const tmp = file + "." + token;
  await writeFile3(tmp, token, { flag: "wx", mode: 384 });
  try {
    try {
      await link(tmp, file);
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
      const owner = await readFile3(file, "utf8").catch(() => "");
      const pid = Number(owner.split("-")[0]);
      if (!Number.isSafeInteger(pid) || pid <= 0) return;
      try {
        process.kill(pid, 0);
        return;
      } catch (e) {
        if (e.code !== "ESRCH") return;
      }
      const guard = file + ".reap";
      try {
        await link(tmp, guard);
      } catch {
        return;
      }
      try {
        if (await readFile3(file, "utf8").catch(() => "") !== owner) return;
        await unlink(file);
        try {
          await link(tmp, file);
        } catch {
          return;
        }
      } finally {
        await unlink(guard);
      }
    }
    return async () => {
      if (await readFile3(file, "utf8") === token) await unlink(file);
    };
  } finally {
    await unlink(tmp);
  }
}
var queues = /* @__PURE__ */ new Map();
async function exclusive(ctx, action) {
  const dir = dataDir(ctx);
  const prior = queues.get(dir) ?? Promise.resolve();
  const task = prior.then(async () => {
    const release = await lease(ctx, "write");
    if (!release) stale();
    try {
      return await action();
    } finally {
      await release();
    }
  });
  const done = task.then(() => {
  }, () => {
  });
  queues.set(dir, done);
  try {
    return await task;
  } finally {
    if (queues.get(dir) === done) queues.delete(dir);
  }
}

// src/host/routes.ts
function effectiveConfig(ctx) {
  return descriptor(ctx, LLM_PI_AI_NS)?.value ?? {};
}
function userConfig(ctx) {
  return descriptor(ctx, LLM_PI_AI_NS)?.user ?? {};
}
function effectiveProfile(ctx, route) {
  return effectiveConfig(ctx).providers?.[route];
}
function userProfile(ctx, route) {
  return userConfig(ctx).providers?.[route];
}
function routeDirectory(ctx) {
  const rows = ctx.get("llm")?.listConfigurableProviders() ?? [];
  return new Map(rows.filter((row) => row.settingsNs === LLM_PI_AI_NS).map((row) => [row.provider, row]));
}
function isDeclared(ctx, route) {
  return routeDirectory(ctx).get(route)?.declared === true;
}
function userModels(ctx, route) {
  const models = userProfile(ctx, route)?.models;
  return Array.isArray(models) ? models.filter((model) => model !== null && typeof model === "object" && typeof model.id === "string") : [];
}
function apiKeyEnvOf(ctx, route) {
  const fromRoute = effectiveProfile(ctx, route)?.apiKeyEnv;
  if (typeof fromRoute === "string" && fromRoute.length > 0) return fromRoute;
  return deriveKeyRef(route);
}
function routeIds(ctx) {
  const effective = effectiveConfig(ctx);
  return [.../* @__PURE__ */ new Set([...Object.keys(effective.providers ?? {}), ...routeDirectory(ctx).keys()])];
}

// src/host/prices.ts
function overrideFor(overrides, binding, route, model) {
  return normalizePrice(overrides[route]?.[model]) ?? normalizePrice(binding?.priceOverrides?.[model]);
}
function modelRefs(ctx, route, catalog, template, snapshotModels) {
  const configured = effectiveProfile(ctx, route)?.models;
  const refs = [];
  const seen = /* @__PURE__ */ new Set();
  const push2 = (id, name2, model) => {
    if (seen.has(id)) return;
    seen.add(id);
    refs.push({ id, ...name2 === void 0 ? {} : { name: name2 }, ...model === void 0 ? {} : { template: model } });
  };
  if (Array.isArray(configured) && configured.length > 0) {
    for (const model of configured) {
      if (model === null || typeof model !== "object" || typeof model.id !== "string") continue;
      push2(model.id, typeof model.name === "string" ? model.name : void 0, catalog?.findModel(template, model.id));
    }
    return refs;
  }
  const installed = catalog?.models(route) ?? [];
  if (installed.length > 0) {
    for (const model of installed) push2(model.id, model.name, model);
    return refs;
  }
  for (const id of Object.keys(snapshotModels)) push2(id, void 0, catalog?.findModel(template, id));
  return refs;
}
function resolved(route, ref, catalog, override, snapshotPrice, snapshotFetchedAt, snapshotOnline, staleReason) {
  let source = "none";
  let price;
  if (override !== void 0) {
    source = "override";
    price = override;
  } else if (snapshotPrice !== void 0) {
    source = "snapshot";
    price = snapshotPrice;
  } else {
    const templatePrice = normalizePrice(ref.template?.cost) ?? normalizePrice(catalog?.findModelByAnyProvider(ref.id)?.cost);
    if (templatePrice !== void 0) {
      source = "template";
      price = templatePrice;
    }
  }
  const view = {
    id: ref.id,
    ...ref.name === void 0 ? {} : { name: ref.name },
    ...price === void 0 ? {} : { price },
    source
  };
  if (snapshotFetchedAt !== void 0 && snapshotPrice !== void 0) view.fetchedAt = snapshotFetchedAt;
  if (snapshotPrice !== void 0 && snapshotOnline !== void 0) view.online = snapshotOnline;
  if (snapshotPrice !== void 0 && staleReason !== void 0) view.staleReason = staleReason;
  return view;
}
async function pricesList(ctx) {
  let catalog;
  try {
    catalog = await loadTemplateCatalog(ctx);
  } catch {
    catalog = void 0;
  }
  const bindings = readBindings(ctx);
  const overrides = readPriceOverrides(ctx);
  const file = await readPriceFile(ctx);
  const directory = routeDirectory(ctx);
  const configured = new Set(Object.keys(effectiveConfig(ctx).providers ?? {}));
  const routes = [];
  for (const route of routeIds(ctx).filter((id) => configured.has(id) || bindings[id] !== void 0)) {
    const binding = bindings[route];
    const declared = directory.get(route)?.declared === true;
    const snapshot2 = file.routes[route];
    const template = binding?.template ?? route;
    const snapshotModels = snapshot2?.models ?? {};
    const models = modelRefs(ctx, route, catalog, template, snapshotModels).map((ref) => {
      const legacyAt = snapshot2?.legacyAt?.[ref.id];
      return resolved(
        route,
        ref,
        catalog,
        overrideFor(overrides, binding, route, ref.id),
        normalizePrice(snapshotModels[ref.id]),
        legacyAt ?? snapshot2?.fetchedAt,
        legacyAt ? false : snapshot2?.online,
        legacyAt ? void 0 : snapshot2?.staleReason
      );
    });
    routes.push({
      route,
      displayName: effectiveProfile(ctx, route)?.displayName ?? directory.get(route)?.displayName ?? route,
      declared,
      bound: binding !== void 0,
      ...binding === void 0 ? {} : { template: binding.template },
      ...snapshot2 === void 0 ? {} : { fetchedAt: snapshot2.fetchedAt, online: snapshot2.online },
      ...snapshot2?.staleReason === void 0 ? {} : { staleReason: snapshot2.staleReason },
      models
    });
  }
  return { routes };
}
async function setPriceOverride(ctx, args) {
  const route = typeof args.route === "string" ? args.route : "";
  const model = typeof args.model === "string" ? args.model : "";
  if (!safeId(route) || !safeId(model)) throw new RpcError("models-helper/bad-request", "参数无效");
  if (!routeIds(ctx).includes(route)) throw new RpcError("models-helper/route-missing", `llm-pi-ai 中没有供应商 "${route}"`);
  if (args.price === null) {
    await exclusive(ctx, () => writePriceOverride(ctx, route, model, null));
    return { route, model };
  }
  const price = normalizePrice(args.price);
  if (price === void 0) throw new RpcError("models-helper/bad-request", "价格无效：input/output 必须是非负数");
  await exclusive(ctx, () => writePriceOverride(ctx, route, model, price));
  return { route, model, override: price };
}

// src/host/groups.ts
import { randomUUID as randomUUID2 } from "node:crypto";
import { readFile as readFile4 } from "node:fs/promises";
import { join as join5 } from "node:path";

// src/host/sources.ts
var MODELS_DEV_URL = "https://models.dev/api.json";
var OPENROUTER_BASE = "https://openrouter.ai/api/v1";
var OPENROUTER_MODELS_URL = OPENROUTER_BASE + "/models";
var DEFAULT_MAX_AGE_MS = 6 * 60 * 60 * 1e3;
var NPM_PROTOCOL = {
  "@ai-sdk/openai-compatible": "openai-completions",
  "@ai-sdk/openai": "openai-responses",
  "@ai-sdk/anthropic": "anthropic-messages",
  "@ai-sdk/google": "google-generative-ai",
  "@openrouter/ai-sdk-provider": "openai-completions"
};
function protocolOfNpm(npm) {
  return npm === void 0 ? void 0 : NPM_PROTOCOL[npm];
}
function normalizeBaseURL(api, url) {
  if (url === void 0) return void 0;
  let out = url.replace(/\/+$/, "");
  if (api === "anthropic-messages") out = out.replace(/\/v1$/, "");
  return out;
}
function positiveInt(value) {
  return typeof value === "number" && Number.isInteger(value) && value > 0 ? value : void 0;
}
function finite(value) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : void 0;
}
function modalities(list) {
  if (!Array.isArray(list)) return void 0;
  const out = ["text", "image"].filter((kind) => list.includes(kind));
  return out.length > 0 ? [...out] : void 0;
}
function modelsDevPrice(cost) {
  const input = finite(cost?.input);
  const output = finite(cost?.output);
  if (input === void 0 || output === void 0) return void 0;
  const tiers = (cost?.tiers ?? []).flatMap((tier) => {
    const above = positiveInt(tier.tier?.size);
    const tin = finite(tier.input);
    const tout = finite(tier.output);
    if (tier.tier?.type !== "context" || above === void 0 || tin === void 0 || tout === void 0) return [];
    return [{
      inputTokensAbove: above,
      input: tin,
      output: tout,
      ...finite(tier.cache_read) === void 0 ? {} : { cacheRead: finite(tier.cache_read) },
      ...finite(tier.cache_write) === void 0 ? {} : { cacheWrite: finite(tier.cache_write) }
    }];
  });
  return {
    input,
    output,
    ...finite(cost?.cache_read) === void 0 ? {} : { cacheRead: finite(cost?.cache_read) },
    ...finite(cost?.cache_write) === void 0 ? {} : { cacheWrite: finite(cost?.cache_write) },
    ...tiers.length > 0 ? { tiers } : {}
  };
}
function modelsDevReasoning(model) {
  if (model.reasoning !== true) return { supported: false };
  const options = model.reasoning_options ?? [];
  const effort = options.find((option) => option.type === "effort");
  if (effort !== void 0) return { supported: true, kind: "effort", efforts: [...effort.values ?? []] };
  if (options.some((option) => option.type === "budget_tokens")) return { supported: true, kind: "budget" };
  if (options.some((option) => option.type === "toggle")) return { supported: true, kind: "toggle" };
  return { supported: true };
}
function normalizeModelsDevProvider(provider, catalog = false) {
  return Object.values(provider.models).flatMap((model) => {
    const nonChat = model.type !== void 0 && model.type !== "chat";
    const tools = typeof model.tool_call === "boolean" ? model.tool_call : void 0;
    if (!catalog && (nonChat || tools === false)) return [];
    const npm = model.provider?.npm ?? provider.npm;
    const api = protocolOfNpm(npm);
    const baseURL = normalizeBaseURL(api, model.provider?.api ?? provider.api);
    const cost = modelsDevPrice(model.cost);
    const out = {
      id: model.id,
      ...catalog ? { tools, nonChat } : {},
      ...typeof model.version === "string" ? { version: model.version } : {},
      ...cost === void 0 && model.cost ? { unconfirmedPrice: true } : {},
      ...model.name === void 0 ? {} : { name: model.name },
      ...model.family === void 0 ? {} : { family: model.family },
      ...api === void 0 ? {} : { api },
      ...baseURL === void 0 ? {} : { baseURL },
      ...api === void 0 && npm !== void 0 ? { npm } : {},
      ...positiveInt(model.limit?.context) === void 0 ? {} : { contextWindow: positiveInt(model.limit?.context) },
      ...positiveInt(model.limit?.output) === void 0 ? {} : { maxTokens: positiveInt(model.limit?.output) },
      ...modalities(model.modalities?.input) === void 0 ? {} : { input: modalities(model.modalities?.input) },
      ...model.reasoning === void 0 ? {} : { reasoning: modelsDevReasoning(model) },
      ...cost === void 0 ? {} : { cost },
      ...model.release_date === void 0 ? {} : { releaseDate: model.release_date },
      ...model.status === void 0 ? {} : { status: model.status }
    };
    return [out];
  });
}
async function readModelsDev(cacheDir2, options = {}) {
  const doc = await cachedFetch(cacheDir2, "models-dev.json", MODELS_DEV_URL, options.maxAgeMs ?? DEFAULT_MAX_AGE_MS, options.force, options.signal);
  const parsed = completeDocument(doc.text);
  return {
    providerIds: Object.keys(parsed),
    provider: (id) => {
      const provider = parsed[id];
      if (provider === void 0) return void 0;
      return {
        ...provider.name === void 0 ? {} : { name: provider.name },
        ...provider.env === void 0 ? {} : { env: provider.env },
        ...provider.api === void 0 ? {} : { api: provider.api },
        models: normalizeModelsDevProvider(provider, options.catalog)
      };
    },
    fetchedAt: doc.fetchedAt,
    online: doc.online,
    checkedAt: Date.now(),
    ...doc.staleReason === void 0 ? {} : { staleReason: doc.staleReason }
  };
}
function perMillion(value) {
  if (typeof value !== "string" || value.trim() === "") return void 0;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 1e6 * 1e6) / 1e6 : void 0;
}
function normalizeOpenRouter(data, catalog = false) {
  return data.flatMap((model) => {
    const params = Array.isArray(model.supported_parameters) ? model.supported_parameters : void 0;
    const tools = params?.includes("tools");
    const outputTypes = model.architecture?.output_modalities;
    const nonChat = outputTypes !== void 0 && !outputTypes.includes("text");
    if (!catalog && (!tools || nonChat)) return [];
    const endpoints = model.endpoints === void 0 ? void 0 : Array.isArray(model.endpoints) && model.endpoints.every((e) => typeof e === "string") ? model.endpoints : [];
    const api = !endpoints || endpoints.includes("/api/v1/chat/completions") ? "openai-completions" : endpoints.includes("/api/v1/messages") ? "anthropic-messages" : void 0;
    const input = perMillion(model.pricing?.prompt);
    const output = perMillion(model.pricing?.completion);
    const cacheRead = perMillion(model.pricing?.input_cache_read);
    const cacheWrite = perMillion(model.pricing?.input_cache_write);
    const contextWindow = positiveInt(model.top_provider?.context_length ?? void 0) ?? positiveInt(model.context_length);
    const maxTokens = positiveInt(model.top_provider?.max_completion_tokens ?? void 0);
    const out = {
      id: model.id,
      ...model.name === void 0 ? {} : { name: model.name },
      api,
      ...catalog ? { tools, nonChat } : {},
      ...model.pricing && (input === void 0 || output === void 0) ? { unconfirmedPrice: true } : {},
      baseURL: normalizeBaseURL(api, OPENROUTER_BASE),
      ...contextWindow === void 0 ? {} : { contextWindow },
      ...maxTokens === void 0 ? {} : { maxTokens },
      ...modalities(model.architecture?.input_modalities) === void 0 ? {} : { input: modalities(model.architecture?.input_modalities) },
      reasoning: !params ? void 0 : params.includes("reasoning") || params.includes("reasoning_effort") ? { supported: true, kind: "effort" } : { supported: false },
      ...input === void 0 || output === void 0 ? {} : {
        cost: {
          input,
          output,
          ...cacheRead === void 0 ? {} : { cacheRead },
          ...cacheWrite === void 0 ? {} : { cacheWrite }
        }
      },
      ...model.created === void 0 ? {} : { releaseDate: new Date(model.created * 1e3).toISOString().slice(0, 10) },
      ...endpoints === void 0 ? {} : { endpoints: [...endpoints] }
    };
    return [out];
  });
}
async function readOpenRouter(cacheDir2, options = {}) {
  const doc = await cachedFetch(cacheDir2, "openrouter-models.json", OPENROUTER_MODELS_URL, options.maxAgeMs ?? DEFAULT_MAX_AGE_MS, options.force, options.signal);
  const parsed = completeDocument(doc.text);
  if (!Array.isArray(parsed.data)) throw new Error("OpenRouter model list has no data array");
  return {
    models: normalizeOpenRouter(parsed.data, options.catalog),
    fetchedAt: doc.fetchedAt,
    online: doc.online,
    ...doc.staleReason === void 0 ? {} : { staleReason: doc.staleReason }
  };
}
function completeDocument(text) {
  const doc = JSON.parse(text);
  if (!doc || typeof doc !== "object" || Array.isArray(doc) || doc.has_more || doc.hasMore || doc.next || doc.next_cursor || doc.nextPageToken || doc.next_page_token || doc.next_page || doc.pagination?.next || doc.pagination?.has_more || doc.links?.next || Array.isArray(doc.data) && [doc.total, doc.total_count, doc.pagination?.total].some((n) => n > doc.data.length)) {
    throw new Error("incomplete");
  }
  return doc;
}
var GO_MODELS_URL = "https://opencode.ai/inference/go/v1/models";
var goProtocols = /* @__PURE__ */ new Map([
  ["chat-completions", "openai-completions"],
  ["responses", "openai-responses"],
  ["messages", "anthropic-messages"],
  ["generate-content", "google-generative-ai"]
]);
var GO_BASES = {
  "openai-completions": "https://opencode.ai/inference/go/openai/v1",
  "openai-responses": "https://opencode.ai/inference/go/openai/v1",
  "anthropic-messages": "https://opencode.ai/inference/go/anthropic",
  "google-generative-ai": "https://opencode.ai/inference/go/google/v1beta"
};
function goTools(...flags) {
  return flags.includes(false) ? false : flags.includes(true) ? true : void 0;
}
function goTransports(entries, model) {
  if (!entries || !Object.keys(entries).length) return { explicitEndpoint: false };
  const goEndpoints = [];
  for (const [name2, endpoint] of Object.entries(entries)) {
    if (["interactions", "embeddings", "systemone"].includes(name2)) continue;
    const api = goProtocols.get(name2);
    if (!api) return { endpointError: "unknown-api" };
    const sdk = endpoint?.sdk?.aisdk;
    if (sdk !== void 0 && protocolOfNpm(sdk) !== api) return { endpointError: "sdk-mismatch" };
    const baseURL = typeof endpoint?.base_url === "string" ? normalizeBaseURL(api, endpoint.base_url) : void 0;
    if (baseURL !== void 0 && baseURL !== GO_BASES[api]) return { endpointError: "url-mismatch" };
    const caps = endpoint?.capabilities;
    const tools = goTools(model.tools, caps?.tools?.supported);
    const effort = caps?.reasoning?.effort;
    const supported = caps?.reasoning?.supported;
    let reasoning = model.reasoning;
    if (supported === false) reasoning = { supported: false };
    else if (supported === true && !reasoning) reasoning = { supported: true };
    if (reasoning?.supported && Array.isArray(effort)) {
      reasoning = { supported: true, kind: "effort", efforts: effort.filter((v) => typeof v === "string") };
    }
    goEndpoints.push({ api, baseURL, tools, reasoning });
  }
  const only = goEndpoints.length === 1 ? goEndpoints[0] : void 0;
  return { goEndpoints, ...only, explicitEndpoint: !!only?.baseURL };
}
function normalizeGo(text) {
  const { data } = completeDocument(text);
  if (!Array.isArray(data)) throw new Error("incomplete");
  return data.flatMap((item) => {
    if (item.type && item.type !== "chat") return [{ id: item.id, nonChat: true }];
    const cost = item.cost?.text;
    const input = item.modalities?.input;
    const capabilities = item.capabilities;
    const tools = goTools(capabilities?.tools?.supported, capabilities?.tool_call, item.tool_call);
    const reasoning = capabilities?.reasoning;
    const supported = typeof reasoning === "boolean" ? reasoning : reasoning?.supported ?? item.reasoning;
    const effort = reasoning?.effort;
    const canonicalId = typeof item.canonical_id === "string" && !/^opencode(-go)?\//i.test(item.canonical_id) && /^[a-zA-Z0-9][a-zA-Z0-9._-]*\/[^\s/]+$/.test(item.canonical_id) ? item.canonical_id : void 0;
    const vendor2 = canonicalId?.split("/")[0];
    const owner = typeof item.owned_by === "string" && !/^opencode(-go)?$/i.test(item.owned_by) ? item.owned_by : void 0;
    const model = {
      ...item,
      reasoning: typeof supported === "boolean" ? supported : void 0,
      reasoning_options: Array.isArray(effort) ? [{ type: "effort", values: effort.filter((v) => typeof v === "string") }] : item.reasoning_options,
      // Keep known non-tool models visible for diagnostics, including those
      // already configured. Eligibility is evaluated separately from presence.
      tool_call: void 0,
      modalities: { input: Array.isArray(input) ? input.map((v) => typeof v === "string" && v.startsWith("image/") ? "image" : v) : [] },
      cost: !cost ? item.cost : item.cost.multipliers?.length ? void 0 : {
        input: cost.input?.price,
        output: cost.output?.price,
        cache_read: cost.input?.cache?.read,
        cache_write: cost.input?.cache?.write
      },
      provider: void 0
    };
    return normalizeModelsDevProvider({ id: "opencode-go", models: { model } }).map((m) => ({
      ...m,
      unconfirmedPrice: !!item.cost && !m.cost,
      tools,
      owner,
      canonicalId,
      vendor: vendor2,
      ...goTransports(item.api, { ...m, tools })
    }));
  });
}

// src/host/groups.ts
function routeIdentity(ctx, route) {
  const profile = effectiveProfile(ctx, route);
  const binding = readBindings(ctx)[route];
  return digest([
    route,
    !!profile,
    profile?.api,
    profile?.baseURL,
    profile?.apiKeyEnv,
    binding?.template,
    binding?.source,
    binding?.baseURL,
    binding?.api,
    ...binding?.instanceId ? [binding.instanceId] : []
  ]);
}
function readOnly(ctx, route, binding) {
  const entry = routeDirectory(ctx).get(route);
  if (!entry || !deepEqual2(entry.settingsPath, ["providers", route])) return "adapter";
  if (entry.declared !== true && !userProfile(ctx, route)?.models?.length) return "catalog";
  const profile = effectiveProfile(ctx, route);
  const user = userProfile(ctx, route);
  const models = userModels(ctx, route);
  if (entry.declared === void 0 || entry.error || !profile || !user || !models.length || user.models?.length !== models.length || !deepEqual2(profile.models?.map((m) => m.id), models.map((m) => m.id)) || models.some((m) => !safeId(m.id)) || new Set(models.map((m) => m.id)).size !== models.length || Object.keys(profile.modelOverrides ?? {}).length || !profile.api || !Object.hasOwn(OFFERED_COMPAT, profile.api) || !profile.baseURL || !safeId(route)) return "configuration";
  if (!binding) return "unbound";
  if (binding.api !== profile.api || normalizeBaseURL(binding.api, binding.baseURL) !== normalizeBaseURL(binding.api, profile.baseURL)) return "configuration";
}
function goRoute(binding) {
  return binding?.template === "opencode-go" && /^https:\/\/opencode\.ai\/(inference|zen)\/go(?:\/[\w.-]+)*\/?$/.test(binding.baseURL);
}
function makeGroup(ctx, routes, name2, id = randomUUID2()) {
  return {
    groupId: id,
    name: name2,
    members: routes.map((routeId) => ({ routeId, identity: routeIdentity(ctx, routeId) })),
    generation: randomUUID2(),
    mappings: [],
    ignores: [],
    access: "binding",
    policy: { mode: "manual" }
  };
}
async function credentialsFor(ctx, group) {
  const values = [];
  for (const { routeId } of group.members) {
    const ref = effectiveProfile(ctx, routeId)?.apiKeyEnv;
    const value = ref ? (await ctx.get("credentials")?.resolve(ref))?.value : void 0;
    values.push(value);
  }
  if (group.access === "go-account" && (!values[0] || values.some((v) => v !== values[0]))) stale();
  return { verifier: digest([group.generation, group.access, group.members, "catalog", GO_MODELS_URL, values]), key: group.access === "go-account" ? values[0] : void 0 };
}
async function authorized(ctx, state, group) {
  if (!state.verifiers[group.generation]) stale();
  for (const m of group.members) {
    if (state.detached.includes(m.identity) || m.identity !== routeIdentity(ctx, m.routeId)) stale();
    if (group.access !== "binding" && !goRoute(readBindings(ctx)[m.routeId])) stale();
  }
  const { verifier, key } = await credentialsFor(ctx, group).catch(() => stale());
  if (state.verifiers[group.generation] !== verifier) stale();
  return key;
}
async function revokeMembership(ctx, config, state, group, route) {
  const members = group.members.filter((m) => m.routeId !== route);
  const valid2 = members.length > 0 && await authorized(ctx, state, group).then(() => true, () => false);
  delete state.verifiers[group.generation];
  delete state.timers[group.generation];
  if (!members.length) {
    config.groups = config.groups.filter((g) => g !== group);
    return;
  }
  group.members = members;
  group.generation = randomUUID2();
  group.policy = { mode: "manual" };
  group.access = "binding";
  group.mappings = group.mappings.filter((m) => m.routeId !== route);
  group.ignores = group.ignores.filter((i) => i.routeId !== route);
  if (valid2) state.verifiers[group.generation] = (await credentialsFor(ctx, group)).verifier;
}
async function observeDetached(ctx, state, config) {
  if (!llmDescriptor(ctx)) return;
  let changed = false;
  for (const group of config.groups) {
    for (const member of group.members) {
      if (!state.detached.includes(member.identity) && member.identity !== routeIdentity(ctx, member.routeId)) {
        state.detached.push(member.identity);
        changed = true;
      }
    }
  }
  if (changed) await saveState(ctx, state);
}
async function legacy(ctx, strict = false) {
  async function load(file) {
    try {
      const { routes } = JSON.parse(await readFile4(join5(legacyDir(ctx), file), "utf8"));
      if (!routes || typeof routes !== "object" || Array.isArray(routes)) invalid();
      return routes;
    } catch (error) {
      if (strict && error.code !== "ENOENT") invalid();
      return {};
    }
  }
  const snapshots = await load("snapshots.json");
  const prices = await load("prices.json");
  const rows = Object.keys(readBindings(ctx)).map((routeId) => ({
    routeId,
    snapshot: Object.hasOwn(snapshots, routeId),
    prices: Object.hasOwn(prices, routeId)
  }));
  return { rows, snapshots, prices };
}
async function migrate(ctx, config, state, prices) {
  const old = await legacy(ctx, true);
  const bindings = readBindings(ctx);
  for (const { routeId: route, snapshot: snapshot2, prices: hasPrices } of old.rows) {
    const profile = effectiveProfile(ctx, route);
    if (!safeId(route) || !profile || readOnly(ctx, route, bindings[route])) {
      if (snapshot2 || hasPrices) stale();
      continue;
    }
    const group = groupFor(config, route);
    if (!group) config.groups.push(makeGroup(ctx, [route], profile.displayName ?? route));
    if (!snapshot2 && !hasPrices) continue;
    if (group) await authorized(ctx, state, group);
    const identity = routeIdentity(ctx, route);
    const ref = profile.apiKeyEnv;
    const data = state.routes[route] ??= emptyRoute(identity);
    if (!ref || !(await ctx.get("credentials")?.resolve(ref))?.value || data.identity !== identity || state.detached.includes(identity) || data.legacyBlocked) stale();
    const current = new Set(userModels(ctx, route).map((m) => m.id));
    const prior = old.snapshots[route];
    const source = old.prices[route];
    for (const row of [prior, source]) {
      if (row === void 0) continue;
      if (!row || !row.models || typeof row.models !== "object" || Array.isArray(row.models) || !Object.keys(row.models).every(safeId)) invalid();
      if ("identity" in row && row.identity !== identity) stale();
    }
    if (prior) {
      const ids = Object.keys(prior.models);
      if (!prior.identity && ids.length && !ids.some((id) => current.has(id))) stale();
      const deleted = /* @__PURE__ */ new Set([...data.deleted, ...ids.filter((id) => !current.has(id))]);
      data.deleted = [...deleted];
      data.configured = [.../* @__PURE__ */ new Set([...data.configured, ...current])];
      data.pending = data.pending.filter((id) => !deleted.has(id) && !current.has(id));
    }
    if (source) {
      for (const [id, value] of Object.entries(source.models)) {
        if (!current.has(id) || prices.routes[route]?.models[id]) continue;
        const price = normalizePrice(value);
        if (!price || !safeId(source.fetchedAt)) invalid();
        const row = prices.routes[route] ??= { fetchedAt: source.fetchedAt, online: false, models: {} };
        row.models[id] = price;
        if (row.online || row.fetchedAt !== source.fetchedAt) (row.legacyAt ??= {})[id] = source.fetchedAt;
      }
    }
  }
  config.migrated = true;
}
async function groupsList(ctx) {
  const view = settingsView(ctx);
  const { config } = view;
  const state = await exclusive(ctx, async () => {
    const data = await readState(ctx);
    checkVersion(ctx, view);
    await observeDetached(ctx, data, config);
    return data;
  });
  const { rows } = await legacy(ctx);
  const llm = ctx.get("llm");
  const live = new Map(llm?.listProviders?.().map((p) => [p.id, p.name]));
  const directory = new Map(llm?.listConfigurableProviders().map((p) => [p.provider, p]));
  const profiles = effectiveConfig(ctx).providers ?? {};
  const bindings = readBindings(ctx);
  const catalog = await loadTemplateCatalog(ctx).catch(() => void 0);
  const all = /* @__PURE__ */ new Set([...Object.keys(profiles), ...live.keys(), ...directory.keys(), ...Object.keys(bindings)]);
  const groups = [];
  const suggestions = /* @__PURE__ */ new Map();
  const ungrouped = [...all].filter((id) => safeId(id) && !groupFor(config, id));
  const entries = [...config.groups, ...ungrouped.map((route) => ({
    groupId: "route:" + route,
    name: profiles[route]?.displayName ?? live.get(route) ?? directory.get(route)?.displayName ?? route,
    members: [{ routeId: route, identity: "" }],
    generation: "",
    ignores: [],
    mappings: [],
    policy: { mode: "manual" },
    access: "binding"
  }))];
  for (const group of entries) {
    const confirmed = !group.groupId.startsWith("route:");
    const members = [];
    const timer = state.timers[group.generation];
    const valid2 = !confirmed || await authorized(ctx, state, group).then(() => true, () => false);
    for (const { routeId } of group.members) {
      const profile = profiles[routeId];
      const binding = bindings[routeId];
      const configured = !!profile || live.has(routeId);
      const pi = directory.get(routeId)?.settingsNs === "llm-pi-ai";
      const local = pi && live.has(routeId) ? await llm?.listModels?.(routeId).catch(() => void 0) : void 0;
      const models = local?.length ? local : profile?.models?.length ? profile.models : pi ? catalog?.models(routeId) ?? [] : [];
      const reason = !valid2 || !configured && binding ? "detached" : !pi ? "adapter" : !profile && directory.get(routeId)?.declared !== true ? "catalog" : readOnly(ctx, routeId, binding);
      members.push({
        routeId,
        configured,
        api: profile?.api,
        source: binding?.source,
        readOnly: reason,
        models: models.map(({ id, name: name2 }) => ({
          routeId,
          modelId: id,
          name: name2,
          canonicalId: group.mappings.find((m) => m.routeId === routeId && m.modelId === id)?.canonicalId
        }))
      });
      if (!reason && binding && routeId.startsWith(binding.template + "-")) {
        const key = JSON.stringify([binding.template, binding.source, goRoute(binding) ? "go" : binding.baseURL]);
        suggestions.set(key, [...suggestions.get(key) ?? [], routeId]);
      }
    }
    groups.push({
      groupId: group.groupId,
      name: group.name,
      confirmed,
      members,
      policy: group.policy,
      ...confirmed && valid2 ? { scopeId: digest([group.generation]) } : {},
      go: group.members.every((m) => goRoute(bindings[m.routeId])),
      ignores: group.ignores,
      access: group.access,
      lastSuccess: timer?.success ? iso(timer.success) : void 0,
      nextAttempt: timer ? iso(timer.next) : void 0
    });
  }
  return {
    groups,
    revision: view.revision,
    llmRevision: view.llmRevision,
    migrated: config.migrated,
    legacy: rows,
    enabled: config.enabled,
    intervalHours: config.intervalHours,
    suggestions: [...suggestions.values()].filter((ids) => ids.length > 1 && new Set(ids.map((id) => groupFor(config, id)?.groupId ?? id)).size > 1)
  };
}
function validatePolicy(p) {
  if (!p || !["manual", "maintain", "subscribe", "follow"].includes(p.mode) || p.additions !== void 0 && !["notify", "add"].includes(p.additions) || p.capability !== void 0 && !["image", "reasoning"].includes(p.capability) || [p.vendor, p.family].some((s) => s !== void 0 && !safeId(s)) || p.mode === "subscribe" && !p.vendor && !p.family && !p.capability) invalid();
  for (const [field, rule] of Object.entries(p.fields ?? {})) {
    if (![...MODEL_FIELDS, "price", "shrink", "missing"].includes(field) || !["auto", "confirm", "ignore"].includes(rule)) invalid();
  }
}
async function editGroups(ctx, edit) {
  await exclusive(ctx, async () => {
    const { ns, config, revision } = checkVersion(ctx, edit.args);
    const state = await readState(ctx);
    const initial = structuredClone(config);
    let importedPrices;
    let rollback;
    const bindings = readBindings(ctx);
    if (edit.method === "sync.configure") {
      const { enabled, intervalHours = config.intervalHours } = edit.args;
      if (typeof enabled !== "boolean" || !Number.isInteger(intervalHours) || intervalHours < 1 || intervalHours > 720) invalid();
      config.enabled = enabled;
      config.intervalHours = intervalHours;
    } else if (edit.method === "groups.migrate") {
      if (edit.args.confirm !== true) invalid();
      if (config.migrated) return;
      importedPrices = await readPriceFile(ctx, true);
      rollback = { state: structuredClone(state), prices: structuredClone(importedPrices) };
      await migrate(ctx, config, state, importedPrices);
    } else if (edit.method === "groups.save") {
      const { groupId, name: name2, routes, confirm } = edit.args;
      const target = config.groups.find((g) => g.groupId === groupId);
      if (!safeId(name2) || !name2.trim() || groupId !== void 0 && !target) invalid();
      if (!routes) {
        if (!target) invalid();
        target.name = name2.trim();
      } else {
        const known = /* @__PURE__ */ new Set([
          ...Object.keys(effectiveConfig(ctx).providers ?? {}),
          ...ctx.get("llm")?.listProviders?.().map((p) => p.id) ?? [],
          ...ctx.get("llm")?.listConfigurableProviders().map((p) => p.provider) ?? []
        ]);
        if (confirm !== true || !Array.isArray(routes) || !routes.length || routes.some((id) => !safeId(id) || !known.has(id)) || new Set(routes).size !== routes.length) invalid();
        const next = [];
        for (const g of config.groups) {
          const rest = g.members.filter((m) => !routes.includes(m.routeId));
          if (g === target) {
            for (const m of rest) next.push(makeGroup(ctx, [m.routeId], m.routeId));
          } else if (rest.length === g.members.length) next.push(g);
          else if (rest.length) {
            const retained = new Set(rest.map((m) => m.routeId));
            next.push({
              ...g,
              members: rest,
              policy: { mode: "manual" },
              access: "binding",
              generation: randomUUID2(),
              mappings: g.mappings.filter((m) => retained.has(m.routeId)),
              ignores: g.ignores.filter((i) => retained.has(i.routeId))
            });
          }
        }
        const updated = makeGroup(ctx, routes, name2.trim(), groupId);
        next.push(updated);
        config.groups = next;
      }
    } else {
      const id = edit.args.groupId;
      const group = config.groups.find((g) => g.groupId === id);
      if (!group) invalid();
      if (edit.method === "groups.policy") {
        validatePolicy(edit.args.policy);
        group.policy = edit.args.policy;
      } else if (edit.method === "groups.authorize") {
        const { access, confirm } = edit.args;
        if (confirm !== true || !["binding", "go-public", "go-account"].includes(access) || access !== "binding" && group.members.some((m) => !goRoute(bindings[m.routeId]))) invalid();
        group.access = access;
        group.generation = randomUUID2();
        group.policy = { mode: "manual" };
        group.ignores = [];
      } else if (edit.method === "groups.map") {
        const { routeId, modelId, canonicalId } = edit.args;
        if (!group.members.some((m) => m.routeId === routeId) || !safeId(modelId) || canonicalId !== void 0 && !safeId(canonicalId)) invalid();
        group.mappings = group.mappings.filter((m) => m.routeId !== routeId || m.modelId !== modelId);
        if (canonicalId) group.mappings.push({ routeId, modelId, canonicalId });
      } else {
        const { rule, restore } = edit.args;
        if (!rule || !group.members.some((m) => m.routeId === rule.routeId) || !["vendor", "family", "model", "change"].includes(rule.kind) || !safeId(rule.value)) invalid();
        group.ignores = group.ignores.filter((i) => !deepEqual2(i, rule));
        if (!restore) group.ignores.push(rule);
      }
    }
    if (deepEqual2(initial, config)) return;
    for (const group of config.groups) {
      if (!initial.groups.some((g) => g.generation === group.generation)) {
        for (const member of group.members) {
          const prior = groupFor(initial, member.routeId);
          const same = !prior || await authorized(ctx, state, prior).then(() => true, () => false);
          if (!same || state.detached.includes(member.identity)) {
            state.routes[member.routeId] = { ...emptyRoute(member.identity), legacyBlocked: true };
          }
          state.detached = state.detached.filter((id) => id !== member.identity);
        }
        state.verifiers[group.generation] = (await credentialsFor(ctx, group)).verifier;
      }
    }
    for (const generation of Object.keys(state.verifiers)) {
      if (!config.groups.some((g) => g.generation === generation)) {
        delete state.verifiers[generation];
        delete state.timers[generation];
      }
    }
    checkVersion(ctx, edit.args);
    state.authority = digest(config);
    try {
      if (importedPrices) {
        await writePriceFile(ctx, importedPrices);
        await saveState(ctx, state);
        for (const group of config.groups) {
          if (group.members.some((m) => bindings[m.routeId])) await authorized(ctx, state, group);
        }
        checkVersion(ctx, edit.args);
      }
      await ctx.get("settings").mutate(ns, [{ op: "set", path: ["sync"], value: config }], revision);
    } catch (error) {
      if (rollback) {
        await saveState(ctx, rollback.state);
        await writePriceFile(ctx, rollback.prices);
      }
      if (/changed since it was read/.test(String(error))) stale();
      throw error;
    }
    if (!importedPrices) await saveState(ctx, state);
  });
  return groupsList(ctx);
}
async function previewKeys(ctx, { groupId }) {
  const { config, revision, llmRevision } = settingsView(ctx);
  const group = config.groups.find((g) => g.groupId === groupId);
  if (!group) invalid();
  const profiles = effectiveConfig(ctx).providers ?? {};
  const refs = /* @__PURE__ */ new Set();
  const data = await readState(ctx);
  await authorized(ctx, data, group);
  for (const member of group.members) {
    if (member.identity !== routeIdentity(ctx, member.routeId)) stale();
    const ref = profiles[member.routeId]?.apiKeyEnv;
    if (ref && !readOnly(ctx, member.routeId, readBindings(ctx)[member.routeId]) && /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(ref)) refs.add(ref);
  }
  const all = routeIds(ctx);
  return {
    revision,
    llmRevision,
    references: [...refs].map((ref) => ({
      ref,
      routes: all.filter((route) => (profiles[route]?.apiKeyEnv || deriveKeyRef(route)) === ref).sort()
    }))
  };
}
function replaceKeys(ctx, args) {
  return exclusive(ctx, async () => {
    const preview = await previewKeys(ctx, args);
    if (!Array.isArray(args.references) || !args.references.length || new Set(args.references.map((r) => r.ref)).size !== args.references.length || args.references.some((r) => !preview.references.some((p) => deepEqual2(p, r)))) invalid();
    checkVersion(ctx, args);
    const results = args.references.map(({ ref }) => ({ ref, status: "unattempted" }));
    if (args.confirm !== true) return results;
    const value = typeof args.value === "string" ? args.value.trim() : "";
    if (!value) invalid();
    const credentials = ctx.get("credentials");
    if (!credentials) return results;
    for (const result of results) {
      try {
        checkVersion(ctx, args);
      } catch {
        break;
      }
      try {
        await credentials.set(result.ref, value);
        result.status = (await credentials.resolve(result.ref))?.value === value ? "success" : "failed";
      } catch {
        result.status = "failed";
      }
    }
    return results;
  });
}

// src/host/updates.ts
import { randomUUID as randomUUID4 } from "node:crypto";

// src/host/catalog.ts
import { join as join6 } from "node:path";
import { readFile as readFile5, rm } from "node:fs/promises";
function scopeOf(binding, group) {
  const access = group?.access ?? "binding";
  const doc = digest([
    1,
    group?.generation ?? binding.instanceId ?? binding.route,
    access,
    binding.source,
    access === "binding" ? null : GO_MODELS_URL
  ]);
  const policy = group?.policy;
  const filter = policy && ["subscribe", "follow"].includes(policy.mode) ? [policy.mode, policy.vendor, policy.family, policy.capability, policy.additions ?? "notify"] : null;
  const sourceScope = digest([doc, binding.route, binding.template, binding.api, binding.baseURL, filter]);
  return { access, doc, sourceScope };
}
var cacheVersion = 4;
async function readGoCache(path2) {
  try {
    const cached2 = JSON.parse(await readFile5(path2, "utf8"));
    if (cached2.version === cacheVersion && Array.isArray(cached2.models) && cached2.models.length && Number.isFinite(cached2.fetchedAt)) return cached2;
  } catch {
  }
}
async function cachedPublic(ctx, binding, group) {
  const { access, doc } = scopeOf(binding, group);
  if (access !== "go-public") return;
  return readGoCache(join6(dataDir(ctx), "cache", doc, "go.json"));
}
async function download(ctx, binding, access, doc, key, signal) {
  const dir = join6(dataDir(ctx), "cache", doc);
  if (access === "binding") {
    if (binding.source.kind === "openrouter") return readOpenRouter(dir, { force: true, signal, catalog: true });
    const source = await readModelsDev(dir, { force: true, signal, catalog: true });
    return {
      models: source.provider(binding.source.provider)?.models ?? [],
      online: source.online,
      fetchedAt: source.fetchedAt,
      staleReason: source.staleReason
    };
  }
  if (access !== "go-public" && (access !== "go-account" || !key)) throw new Error("unauthorized");
  const headers = { accept: "application/json", "user-agent": "dsh-models-helper" };
  if (access === "go-account") headers.authorization = "Bearer " + key;
  const path2 = join6(dir, "go.json");
  const previous = await readGoCache(path2);
  if (previous?.etag) headers["if-none-match"] = previous.etag;
  if (previous?.modified) headers["if-modified-since"] = previous.modified;
  signal.throwIfAborted();
  const response = await fetch(GO_MODELS_URL, {
    headers,
    redirect: "error",
    credentials: "omit",
    signal: AbortSignal.any([signal, AbortSignal.timeout(6e4)])
  });
  const noStore = /no-store/i.test(response.headers.get("cache-control") ?? "");
  if (response.status === 304 && previous) {
    if (noStore) await rm(path2, { force: true });
    return { models: previous.models, fetchedAt: previous.fetchedAt, online: true, noStore };
  }
  if (response.status !== 200) throw new Error("HTTP " + response.status);
  if (/rel="?next/i.test(response.headers.get("link") ?? "")) throw new Error("incomplete");
  const models = normalizeGo(await response.text());
  signal.throwIfAborted();
  const fetchedAt = Date.now();
  if (noStore) await rm(path2, { force: true });
  else if (models.length && models.every((m) => safeId(m.id))) {
    await writeJson(path2, { version: cacheVersion, models, fetchedAt, etag: response.headers.get("etag"), modified: response.headers.get("last-modified") });
  }
  return { models, fetchedAt, online: true, noStore };
}
var running = /* @__PURE__ */ new Map();
var queue = Promise.resolve();
function cancelCatalog(ctx, binding, group) {
  const { doc } = scopeOf(binding, group);
  running.get(join6(dataDir(ctx), doc))?.controller.abort();
  if (group?.access === "go-account") {
    const scope = scopeOf(binding, { ...group, access: "go-public" });
    running.get(join6(dataDir(ctx), scope.doc))?.controller.abort();
  }
}
async function fetchCatalog(ctx, binding, group, authorize, signal) {
  const { access, doc } = scopeOf(binding, group);
  const id = join6(dataDir(ctx), doc);
  signal.throwIfAborted();
  let task = running.get(id);
  if (!task || task.controller.signal.aborted) {
    const controller = new AbortController();
    const result = queue.then(async () => {
      controller.signal.throwIfAborted();
      const key = await authorize();
      controller.signal.throwIfAborted();
      return download(ctx, binding, access, doc, key, controller.signal);
    }).finally(() => {
      if (running.get(id)?.controller === controller) running.delete(id);
    });
    queue = result.then(() => {
    }, () => {
    });
    task = { result, users: 0, controller };
    running.set(id, task);
  }
  task.users++;
  const stopped = AbortSignal.any([signal, task.controller.signal]);
  let cancel;
  const abort = new Promise((_, reject) => {
    cancel = () => reject(stopped.reason);
    stopped.addEventListener("abort", cancel, { once: true });
  });
  try {
    return await Promise.race([task.result, abort]);
  } finally {
    stopped.removeEventListener("abort", cancel);
    if (--task.users === 0 && signal.aborted) task.controller.abort();
  }
}
function chatOrMessages(api) {
  return api === "openai-completions" || api === "anthropic-messages";
}
function unverifiedGoPair(binding, model, exact) {
  if (binding.template !== "opencode-go" || binding.source.kind !== "models-dev" || binding.source.provider !== "opencode-go" || !exact || !model.api || model.api === exact.api) return false;
  return chatOrMessages(model.api) && chatOrMessages(exact.api) && (binding.api === model.api || binding.api === exact.api) && normalizeBaseURL(binding.api, binding.baseURL) === GO_BASES[binding.api] && model.baseURL === GO_BASES[model.api] && normalizeBaseURL(exact.api, exact.baseUrl) === GO_BASES[exact.api];
}
function matchCatalog(obs, binding, catalog, go, configured = /* @__PURE__ */ new Set()) {
  const { template, api, baseURL } = binding;
  const target = normalizeBaseURL(api, baseURL);
  const templates = catalog.models(template).filter((m) => m.api === api && (!m.baseUrl || normalizeBaseURL(api, m.baseUrl) === target));
  if (!templates.length) throw new Error("template-missing");
  const templateIds = new Set(templates.map((m) => m.id));
  const gateway = !go && template === "openrouter" && (binding.source.kind === "openrouter" || binding.source.provider === "openrouter") && target === normalizeBaseURL(api, OPENROUTER_BASE);
  const ids = /* @__PURE__ */ new Set();
  const issues = [];
  const source = [];
  for (let model of obs.models) {
    const { id } = model;
    if (!safeId(id)) throw new Error("source-conflict");
    if (ids.has(id) || [model.name, model.family, model.vendor, model.owner, model.canonicalId, model.version, model.releaseDate].some((v) => v !== void 0 && !safeId(v))) {
      issues.push({ modelId: id, reason: "source-conflict", detail: ids.has(id) ? "duplicate-id" : "invalid-metadata" });
      continue;
    }
    ids.add(id);
    const exact = catalog.findModel(template, id);
    if (model.nonChat && !configured.has(id) && !model.api && (go || !gateway && !templateIds.has(id))) continue;
    if (go && model.endpointError) {
      issues.push({ modelId: id, reason: "source-conflict", detail: model.endpointError });
      continue;
    }
    if (go && model.goEndpoints) {
      const endpoint = model.goEndpoints.find((e) => e.api === api);
      if (!endpoint) {
        if (configured.has(id) || model.goEndpoints.length && templateIds.has(id)) {
          issues.push({ modelId: id, reason: "source-conflict", detail: "protocol-switch" });
        }
        continue;
      }
      model = { ...model, ...endpoint, explicitEndpoint: !!endpoint.baseURL };
    } else if (!go && unverifiedGoPair(binding, model, exact)) {
      issues.push({ modelId: id, reason: "protocol-unverified", detail: "template-mismatch" });
      source.push({ id, name: model.name, protocolUnverified: true });
      continue;
    }
    if (gateway && binding.source.kind === "openrouter" && !model.api && model.endpoints?.length && model.endpoints.every((e) => e === "/api/v1/responses" || e === "/api/v1/completions" || e === "/api/v1/batches")) {
      if (configured.has(id) || templateIds.has(id) && !model.endpoints.every((e) => e === "/api/v1/batches")) {
        issues.push({ modelId: id, reason: "source-conflict", detail: "protocol-switch" });
      }
      continue;
    }
    const messages = gateway && api === "anthropic-messages" && binding.source.kind === "openrouter" && model.endpoints?.includes("/api/v1/messages");
    const protocol = messages ? api : model.api ?? (go ? exact?.api : void 0);
    const url = model.baseURL ?? (go && exact?.api === protocol ? exact?.baseUrl : void 0);
    if ((go || gateway) && (!protocol || !url)) {
      issues.push({ modelId: id, reason: "incomplete", detail: model.endpoints?.length ? "unknown-api" : "missing-endpoint" });
      continue;
    }
    if (protocol !== api || normalizeBaseURL(api, url) !== target) {
      if (configured.has(id) || templateIds.has(id) || (go || gateway) && protocol === api) {
        issues.push({ modelId: id, reason: "source-conflict", detail: protocol === api ? "url-mismatch" : "protocol-switch" });
      }
      continue;
    }
    if (exact && exact.api === protocol && !templateIds.has(id)) {
      issues.push({ modelId: id, reason: "source-conflict", detail: "url-mismatch" });
      continue;
    }
    if (exact && exact.api !== protocol) {
      const verifiedGo = go && template === "opencode-go" && model.explicitEndpoint && model.goEndpoints?.some((e) => e.api === exact.api && e.baseURL && e.baseURL === normalizeBaseURL(e.api, exact.baseUrl));
      const verifiedRouter = gateway && chatOrMessages(api) && chatOrMessages(exact.api) && (!exact.baseUrl || normalizeBaseURL(exact.api, exact.baseUrl) === normalizeBaseURL(exact.api, OPENROUTER_BASE));
      if (!verifiedGo && !verifiedRouter) {
        issues.push({ modelId: id, reason: "source-conflict", detail: "template-mismatch" });
        continue;
      }
      source.push({ ...model, api, gatewayOnly: true });
    } else source.push({ ...model, api });
  }
  if (!source.length && !issues.length) throw new Error("empty");
  const rejected = new Set(issues.filter((i) => i.reason !== "protocol-unverified").map((i) => i.modelId));
  return { source: source.filter((m) => !rejected.has(m.id)), templates, issues };
}

// src/host/journal.ts
import { randomUUID as randomUUID3 } from "node:crypto";
function changes(routeId, state, before, after) {
  const items = [];
  const a = new Map(before.map((m) => [m.id, m]));
  const b = new Map(after.map((m) => [m.id, m]));
  for (const modelId of /* @__PURE__ */ new Set([...a.keys(), ...b.keys()])) {
    const old = a.get(modelId);
    const next = b.get(modelId);
    const base = { routeId, modelId, status: "pending", identity: state.identity, epoch: state.epoch };
    const owned = state.owned[modelId];
    if (!old || !next) {
      if (old && !deepEqual2(old, { id: modelId, ...modelFieldsOf(old) })) invalid();
      items.push({ ...base, field: old ? "remove" : "add", before: old, after: next, previousOwner: owned });
    } else {
      for (const field of MODEL_FIELDS) {
        if (!deepEqual2(old[field], next[field])) {
          items.push({ ...base, field, before: old[field], after: next[field], previousOwner: owned?.[field] });
        }
      }
    }
  }
  return items;
}
function valueOf(models, item) {
  const model = models.find((m) => m.id === item.modelId);
  return item.field === "add" || item.field === "remove" ? model : model?.[item.field];
}
function advance(route, item, owned) {
  const id = item.modelId;
  if (item.field === "remove") {
    delete route.owned[id];
    route.deleted = [.../* @__PURE__ */ new Set([...route.deleted, id])];
    route.configured = route.configured.filter((m) => m !== id);
  } else if (item.field === "add") {
    route.owned[id] = owned ?? {};
    route.deleted = route.deleted.filter((m) => m !== id);
    route.pending = route.pending.filter((m) => m !== id);
    route.configured = [.../* @__PURE__ */ new Set([...route.configured, id])];
  } else {
    const fields = route.owned[id] ??= {};
    if (owned === void 0) delete fields[item.field];
    else fields[item.field] = owned;
  }
}
function isInverse(item, original) {
  return original.routeId === item.routeId && original.modelId === item.modelId && (item.field === "add" ? original.field === "remove" : item.field === "remove" ? original.field === "add" : original.field === item.field);
}
async function recover(ctx, state) {
  if (!llmDescriptor(ctx)) return;
  let dirty = false;
  for (const entry of state.history) {
    const original = state.history.find((h) => h.batchId === entry.undoOf);
    const current = /* @__PURE__ */ new Map();
    for (const item of entry.items) {
      if (item.status !== "pending") continue;
      dirty = true;
      const { routeId } = item;
      const data = state.routes[routeId];
      if (!current.has(routeId)) {
        current.set(routeId, effectiveProfile(ctx, routeId) && routeIdentity(ctx, routeId) === item.identity ? userModels(ctx, routeId) : null);
      }
      const models = current.get(routeId);
      if (!data || data.identity !== item.identity || data.epoch !== item.epoch || !models) {
        item.status = "conflict";
        continue;
      }
      const value = valueOf(models, item);
      if (!deepEqual2(value, item.after) || item.field !== "remove" && !models.some((m) => m.id === item.modelId)) {
        item.status = deepEqual2(value, item.before) ? "failed" : "conflict";
        continue;
      }
      item.status = "applied";
      entry.writtenAt ??= iso(Date.now());
      data.writtenAt = entry.writtenAt;
      const source = original?.items.find((i) => isInverse(item, i));
      if (source) source.status = "undone";
      const owned = item.field === "add" ? modelFieldsOf(item.after) : item.after;
      const restored = item.restore ? item.restore.owner : source?.previousOwner;
      advance(data, item, entry.origin === "undo" ? restored : owned);
    }
  }
  if (dirty) await saveState(ctx, state);
}
async function commit(ctx, state, origin, updates, version, guard, skipped = /* @__PURE__ */ new Map(), original) {
  const ops = [];
  const journal = { batchId: randomUUID3(), createdAt: iso(Date.now()), origin, items: [], undoOf: original?.batchId };
  checkVersion(ctx, version);
  for (const [route, models] of updates) {
    const data = state.routes[route];
    if (!data || !models.length) invalid();
    const items = changes(route, data, userModels(ctx, route), models);
    if (!items.length) continue;
    if (original) {
      for (const item of items) {
        const source = original.items.find((i) => isInverse(item, i));
        if (!source || source.status !== "applied") stale();
        item.restore = { owner: source.previousOwner };
        delete item.previousOwner;
      }
    }
    journal.items.push(...items);
    ops.push({ op: "set", path: ["providers", route, "models"], value: models });
  }
  if (ops.length) {
    const settings = ctx.get("settings");
    if (!settings) stale();
    state.history = [journal, ...state.history.slice(0, 49)];
    await saveState(ctx, state);
    try {
      await guard();
      checkVersion(ctx, version);
    } catch (error) {
      for (const item of journal.items) item.status = "failed";
      await saveState(ctx, state);
      throw error;
    }
    try {
      await settings.mutate(LLM_PI_AI_NS, ops, version.llmRevision);
    } catch (error) {
      if (/changed since it was read/.test(String(error))) {
        for (const item of journal.items) item.status = "failed";
        await saveState(ctx, state);
        stale();
      }
    }
    await recover(ctx, state);
  }
  const results = [.../* @__PURE__ */ new Set([...updates.keys(), ...skipped.keys()])].map((route) => {
    const rows = journal.items.filter((i) => i.routeId === route);
    const applied = rows.filter((i) => i.status === "applied");
    return {
      route,
      changed: new Set(applied.map((i) => i.modelId)).size,
      skipped: (skipped.get(route) ?? 0) + rows.length - applied.length,
      errorCode: rows.length !== applied.length ? "models-helper/write-failed" : void 0
    };
  });
  return { batchId: ops.length ? journal.batchId : void 0, revision: llmDescriptor(ctx)?.revision ?? -1, results };
}
function history(ctx) {
  return exclusive(ctx, async () => {
    const state = await readState(ctx);
    await recover(ctx, state);
    return state.history.map(({ items, ...summary }) => ({
      ...summary,
      items: items.map(({ routeId, modelId, field, status }) => ({ routeId, modelId, field, status }))
    }));
  });
}
function removalSafe(ctx, route, id) {
  const selection = ctx.get("agentDefaultModel")?.currentSelection();
  return selection?.provider !== route || selection.model !== id;
}
async function prepareUndo(ctx, batchId) {
  const state = await readState(ctx);
  await recover(ctx, state);
  const version = settingsView(ctx);
  const entry = state.history.find((h) => h.batchId === batchId);
  if (!entry || entry.undoOf) invalid();
  const bindings = readBindings(ctx);
  const updates = /* @__PURE__ */ new Map();
  const skipped = /* @__PURE__ */ new Map();
  const writable = /* @__PURE__ */ new Map();
  const items = [];
  const newer = state.history.slice(0, state.history.indexOf(entry));
  for (const item of entry.items) {
    const { routeId: route, modelId: id, field } = item;
    const row = { routeId: route, modelId: id, field };
    items.push(row);
    if (item.status !== "applied") {
      row.reason = "inactive";
      continue;
    }
    const models = updates.get(route) ?? structuredClone(userModels(ctx, route));
    const locks = bindings[route]?.locks ?? [];
    const model = models.find((m) => m.id === id);
    const locked = field === "add" || field === "remove" ? MODEL_FIELDS.some((f) => locks.includes(id + "/" + f)) : locks.includes(id + "/" + field);
    const later = newer.some((h) => h.items.some((i) => i.status === "applied" && i.routeId === route && i.modelId === id && (field === "add" || field === "remove" || i.field === field || i.field === "add" || i.field === "remove")));
    if (!writable.has(route)) {
      writable.set(route, readOnly(ctx, route, bindings[route]) ? void 0 : routeIdentity(ctx, route));
    }
    const data = state.routes[route];
    if (writable.get(route) !== item.identity || data?.identity !== item.identity || data.epoch !== item.epoch || state.detached.includes(item.identity)) row.reason = "readOnly";
    else if (locked) row.reason = "locked";
    else if (later) row.reason = "later";
    else if (!deepEqual2(valueOf(models, item), item.after) || field !== "remove" && !model) row.reason = "changed";
    else if (field === "add" && models.length < 2) row.reason = "last";
    else if (field === "add" && !removalSafe(ctx, route, id)) row.reason = "default";
    if (row.reason) {
      skipped.set(route, (skipped.get(route) ?? 0) + 1);
      continue;
    }
    if (field === "add") models.splice(models.indexOf(model), 1);
    else if (field === "remove") models.push(structuredClone(item.before));
    else if (item.before === void 0) delete model[field];
    else model[field] = item.before;
    updates.set(route, models);
  }
  checkVersion(ctx, version);
  const token = digest([batchId, version.revision, version.llmRevision, items]);
  return { state, version, entry, updates, skipped, preview: { token, items } };
}
function previewUndo(ctx, { batchId }) {
  return exclusive(ctx, async () => (await prepareUndo(ctx, batchId)).preview);
}
function undo(ctx, { batchId, token }) {
  return exclusive(ctx, async () => {
    const { state, version, entry, updates, skipped, preview } = await prepareUndo(ctx, batchId);
    if (token !== void 0 && token !== preview.token) stale();
    return commit(ctx, state, "undo", updates, version, async () => {
      for (const route of updates.keys()) {
        if (readOnly(ctx, route, readBindings(ctx)[route]) || routeIdentity(ctx, route) !== state.routes[route]?.identity) stale();
        const kept = new Set(updates.get(route).map((m) => m.id));
        if (userModels(ctx, route).some((m) => !kept.has(m.id) && !removalSafe(ctx, route, m.id))) stale();
      }
    }, skipped, entry);
  });
}

// src/shared/selection.ts
function byId(rows) {
  return new Map(rows.map((row) => [row.id, row]));
}
function gapFields(row) {
  return row.fields.filter((field) => field.old === void 0 && !field.protected).map((field) => field.field);
}
function defaultApplySelection(diff) {
  const rows = [];
  for (const row of diff.added) if (row.defaultChecked) rows.push({ id: row.id, mode: "add" });
  for (const row of diff.updates) {
    const fields = row.fields.map((field) => field.field);
    if (fields.length > 0) rows.push({ id: row.id, mode: "update", fields });
  }
  for (const row of diff.conflicts) {
    const fields = gapFields(row);
    if (fields.length > 0) rows.push({ id: row.id, mode: "update", fields });
  }
  return rows;
}
function selectionProblem(diff, selection) {
  const added = byId(diff.added);
  const candidates = byId(diff.candidates);
  const updates = byId(diff.updates);
  const conflicts = byId(diff.conflicts);
  const removed = byId(diff.removed);
  for (const item of selection) {
    if (typeof item.id !== "string" || item.id.length === 0) return { reason: "invalid" };
    if (item.mode === "add") {
      if (added.has(item.id) || candidates.has(item.id)) continue;
      if (updates.has(item.id) || conflicts.has(item.id)) return { reason: "wrong-mode", id: item.id, mode: item.mode };
      return { reason: "unknown-model", id: item.id, mode: item.mode };
    }
    if (item.mode === "remove") {
      if (removed.has(item.id)) continue;
      if (added.has(item.id) || candidates.has(item.id) || updates.has(item.id) || conflicts.has(item.id)) {
        return { reason: "wrong-mode", id: item.id, mode: item.mode };
      }
      return { reason: "unknown-model", id: item.id, mode: item.mode };
    }
    if (item.mode === "update") {
      const row = updates.get(item.id) ?? conflicts.get(item.id);
      if (row === void 0) {
        if (added.has(item.id) || candidates.has(item.id)) return { reason: "wrong-mode", id: item.id, mode: item.mode };
        return { reason: "unknown-model", id: item.id, mode: item.mode };
      }
      const fields = Array.isArray(item.fields) ? item.fields : [];
      if (fields.length === 0) return { reason: "empty-fields", id: item.id };
      const allowed = new Set(row.fields.map((field) => field.field));
      for (const field of fields) {
        if (!allowed.has(field)) return { reason: "field-not-in-diff", id: item.id, field };
      }
      continue;
    }
    return { reason: "invalid" };
  }
  return void 0;
}

// src/host/apply.ts
var APPLY_FIELDS = /* @__PURE__ */ new Set([
  "name",
  "contextWindow",
  "maxTokens",
  "input",
  "reasoningEfforts",
  "compat"
]);
function applySelection(current, desired, selection) {
  const desiredById = new Map(desired.map((model) => [model.id, model]));
  const removed = /* @__PURE__ */ new Set();
  const additions = [];
  const updates = [];
  for (const item of selection) {
    if (typeof item.id !== "string") continue;
    if (item.mode === "remove") {
      removed.add(item.id);
      continue;
    }
    if (item.mode === "add") {
      const plan = desiredById.get(item.id);
      if (plan !== void 0) additions.push({ id: plan.id, ...definedFields(plan.fields) });
      continue;
    }
    const fields = Array.isArray(item.fields) ? item.fields.filter((field) => APPLY_FIELDS.has(field)) : [];
    if (fields.length > 0) updates.push({ id: item.id, fields });
  }
  const models = current.filter((model) => !removed.has(model.id)).map((model) => cloneJson(model));
  const byId2 = new Map(models.map((model) => [model.id, model]));
  for (const addition of additions) {
    if (byId2.has(addition.id)) continue;
    models.push(addition);
    byId2.set(addition.id, addition);
  }
  for (const update of updates) {
    const entry = byId2.get(update.id);
    const plan = desiredById.get(update.id);
    if (entry === void 0 || plan === void 0) continue;
    for (const field of update.fields) {
      const value = plan.fields[field];
      if (value === void 0) delete entry[field];
      else entry[field] = value;
    }
  }
  return models;
}

// src/host/merge.ts
function offeredCompat(compat, api) {
  if (compat === void 0) return void 0;
  const offered = OFFERED_COMPAT[api];
  const out = {};
  for (const key of offered) {
    if (Object.hasOwn(compat, key) && compat[key] !== void 0) out[key] = compat[key];
  }
  return Object.keys(out).length > 0 ? out : void 0;
}
function hasWithheldCompat(compat, api) {
  if (compat === void 0) return false;
  const offered = new Set(OFFERED_COMPAT[api]);
  return Object.keys(compat).some((key) => !offered.has(key));
}
function routeCompatFor(templateModels, api) {
  const offered = OFFERED_COMPAT[api];
  const out = {};
  if (templateModels.length === 0) return out;
  for (const field of offered) {
    const first = templateModels[0]?.compat?.[field];
    if (first === void 0) continue;
    if (templateModels.every((model) => deepEqual2(model.compat?.[field], first))) out[field] = first;
  }
  return out;
}
function hasNonOff(efforts) {
  return Object.entries(efforts).some(([level, value]) => level !== "off" && value !== null);
}
function geminiEfforts(efforts) {
  const out = {};
  if (Object.hasOwn(efforts, "off") && efforts.off === null) out.off = null;
  for (const level of GEMINI_LEVELS) {
    const value = efforts[level];
    if (value !== void 0 && value === level) out[level] = value;
  }
  return out;
}
function effortsFromThinkingLevelMap(map, api) {
  if (map === void 0) return void 0;
  const efforts = {};
  for (const level of THINKING_LEVELS) {
    if (Object.hasOwn(map, level)) {
      const value = map[level];
      if (value === null) {
        if (level === "off") efforts.off = null;
        continue;
      }
      if (typeof value === "string") efforts[level] = value;
      continue;
    }
    if (level === "off") efforts.off = null;
    else if (level === "minimal" || level === "low" || level === "medium" || level === "high") efforts[level] = level;
  }
  const final = api === "google-generative-ai" ? geminiEfforts(efforts) : efforts;
  if (!hasNonOff(final)) return false;
  return final;
}
function effortsFromSource(reasoning, api) {
  if (reasoning === void 0) return { value: void 0, inferred: false };
  if (!reasoning.supported) return { value: false, inferred: false };
  let efforts;
  let inferred = false;
  if (reasoning.kind === "effort" && reasoning.efforts !== void 0 && reasoning.efforts.length > 0) {
    efforts = {};
    for (const raw of reasoning.efforts) {
      if (raw === "none") efforts.off = "none";
      else if (THINKING_LEVELS.includes(raw)) efforts[raw] = raw;
    }
    if (api === "google-generative-ai") {
      const gemini = geminiEfforts(efforts);
      gemini.off = null;
      efforts = gemini;
    }
    if (!hasNonOff(efforts)) return { value: void 0, inferred: true };
  } else if (reasoning.kind === "budget") {
    efforts = { off: null, low: "low", medium: "medium", high: "high" };
    inferred = true;
  } else {
    efforts = { off: null, high: "high" };
    inferred = true;
  }
  const final = api === "google-generative-ai" ? geminiEfforts(efforts) : efforts;
  return { value: hasNonOff(final) ? final : void 0, inferred };
}
function commonPrefixLength(a, b) {
  const limit = Math.min(a.length, b.length);
  let index = 0;
  while (index < limit && a[index] === b[index]) index += 1;
  return index;
}
function sameSeries(id, family, templateModels) {
  if (family !== void 0 && family.length > 0) {
    const needle = family.toLowerCase();
    const byFamily = templateModels.filter((model) => {
      const hay = model.id.toLowerCase();
      return hay.includes(needle) || needle.includes(hay);
    });
    if (byFamily.length > 0) return byFamily;
  }
  const ranked = templateModels.map((model) => ({ model, length: commonPrefixLength(model.id, id) })).filter((entry) => entry.length >= 3);
  if (ranked.length === 0) return [];
  const best = Math.max(...ranked.map((entry) => entry.length));
  return ranked.filter((entry) => entry.length === best).map((entry) => entry.model);
}
function inferredCompat(candidates, api) {
  if (candidates.length === 0) return void 0;
  const out = {};
  for (const field of OFFERED_COMPAT[api]) {
    if (!candidates.every((model) => model.compat !== void 0 && Object.hasOwn(model.compat, field))) continue;
    const first = candidates[0]?.compat?.[field];
    if (candidates.every((model) => deepEqual2(model.compat?.[field], first))) out[field] = first;
  }
  return Object.keys(out).length > 0 ? out : void 0;
}
function inputOf(value) {
  if (value === void 0) return void 0;
  const out = value.filter((kind) => kind === "text" || kind === "image");
  return out.length > 0 ? out : void 0;
}
function removeRouteCompat(compat, routeCompat) {
  if (compat === void 0) return void 0;
  const out = {};
  for (const [key, value] of Object.entries(compat)) {
    if (deepEqual2(routeCompat[key], value)) continue;
    out[key] = value;
  }
  return Object.keys(out).length > 0 ? out : void 0;
}
function mergePrice(source, template) {
  if (source !== void 0) return source;
  if (template !== void 0) return template;
  return void 0;
}
function planGroup(input) {
  const { api, sourceModels, templateModels } = input;
  const routeCompat = input.existingCompat ?? routeCompatFor(templateModels, api);
  const sourceById = new Map(sourceModels.map((model) => [model.id, model]));
  const templateById = new Map(templateModels.map((model) => [model.id, model]));
  const ids = [];
  for (const model of sourceModels) ids.push(model.id);
  for (const model of templateModels) if (!sourceById.has(model.id)) ids.push(model.id);
  const models = [];
  let withheldCompat = 0;
  let templateOnly = 0;
  let noTemplate = 0;
  for (const id of ids) {
    const source = sourceById.get(id);
    const template = templateById.get(id);
    models.push(planModel({ id, source, template, templateModels, api, routeCompat }));
    if (template !== void 0 && hasWithheldCompat(template.compat, api)) withheldCompat += 1;
    if (source === void 0) templateOnly += 1;
    if (source !== void 0 && template === void 0) noTemplate += 1;
  }
  return { routeCompat, models, withheldCompat, templateOnly, noTemplate };
}
function planModel(input) {
  const { id, source, template, api, routeCompat } = input;
  const fields = {};
  const provenance = {};
  if (source?.protocolUnverified) {
    return { id, inTemplate: !!template, templateOnly: false, fields, provenance };
  }
  if (source?.name !== void 0) {
    fields.name = source.name;
    provenance.name = "source";
  } else if (template?.name !== void 0) {
    fields.name = template.name;
    provenance.name = "template";
  }
  if (source?.contextWindow !== void 0) {
    fields.contextWindow = source.contextWindow;
    provenance.contextWindow = "source";
  } else if (template?.contextWindow !== void 0) {
    fields.contextWindow = template.contextWindow;
    provenance.contextWindow = "template";
  }
  if (source?.maxTokens !== void 0) {
    fields.maxTokens = source.maxTokens;
    provenance.maxTokens = "source";
  } else if (template?.maxTokens !== void 0) {
    fields.maxTokens = template.maxTokens;
    provenance.maxTokens = "template";
  }
  const modalities2 = inputOf(source?.input) ?? inputOf(template?.input);
  if (modalities2 !== void 0) {
    fields.input = modalities2;
    provenance.input = source?.input !== void 0 ? "source" : "template";
  }
  const fromTemplate = source?.explicitEndpoint !== void 0 && source.reasoning !== void 0 ? void 0 : effortsFromThinkingLevelMap(template?.thinkingLevelMap, api);
  if (fromTemplate !== void 0) {
    fields.reasoningEfforts = fromTemplate;
    provenance.reasoningEfforts = "template";
  } else if (source?.reasoning !== void 0) {
    const derived = effortsFromSource(source.reasoning, api);
    if (derived.value !== void 0) {
      fields.reasoningEfforts = derived.value;
      provenance.reasoningEfforts = derived.inferred ? "inferred" : "source";
    } else if (derived.inferred) {
      provenance.reasoningEfforts = "inferred";
    }
  } else if (template?.reasoning === false) {
    fields.reasoningEfforts = false;
    provenance.reasoningEfforts = "template";
  }
  const compatFromTemplate = removeRouteCompat(offeredCompat(template?.compat, api), routeCompat);
  if (compatFromTemplate !== void 0) {
    fields.compat = compatFromTemplate;
    provenance.compat = "template";
  } else if (template === void 0 && !source?.gatewayOnly) {
    const series = sameSeries(id, source?.family, input.templateModels);
    const inferred = removeRouteCompat(inferredCompat(series, api), routeCompat);
    if (inferred !== void 0) {
      fields.compat = inferred;
      provenance.compat = "inferred";
    }
  }
  const price = mergePrice(source?.cost, template?.cost);
  return {
    id,
    inTemplate: template !== void 0,
    templateOnly: source === void 0,
    fields,
    provenance,
    ...price === void 0 ? {} : { price }
  };
}

// src/host/diff.ts
function isLocked(locks, model, field) {
  return locks.has(`${model}/${field}`);
}
function addedFields(desired) {
  const fields = [];
  for (const field of MODEL_FIELDS) {
    const next = desired.fields[field];
    if (next === void 0) continue;
    fields.push({ field, new: next, provenance: desired.provenance[field] ?? "source" });
  }
  return fields;
}
function updateFields(input) {
  const { desired, current, snapshotFields, hasSnapshot, locks } = input;
  const currentFields = modelFieldsOf(current);
  const fields = [];
  let conflicts = 0;
  for (const field of MODEL_FIELDS) {
    if (isLocked(locks, desired.id, field)) continue;
    const old = currentFields[field];
    const next = desired.fields[field];
    if (deepEqual2(old, next)) continue;
    if (!hasSnapshot) {
      if (old !== void 0) conflicts += 1;
      fields.push({ field, old, new: next, provenance: desired.provenance[field] ?? "source" });
      continue;
    }
    const snap = snapshotFields?.[field];
    if (deepEqual2(old, snap)) {
      fields.push({ field, old, new: next, provenance: desired.provenance[field] ?? "source" });
      continue;
    }
    if (deepEqual2(next, snap)) continue;
    conflicts += 1;
    fields.push({ field, protected: true, old, new: next, provenance: desired.provenance[field] ?? "source" });
  }
  return { fields, conflicts };
}
function computeDiff(input) {
  const locks = new Set(input.locks);
  const currentById = new Map(input.current.map((model) => [model.id, model]));
  const presentIds = input.presentIds ?? new Set(input.desired.map((model) => model.id));
  const snapshotModels = input.snapshot?.models;
  const diff = { added: [], candidates: [], updates: [], conflicts: [], removed: [] };
  for (const desired of input.desired) {
    const current = currentById.get(desired.id);
    if (current === void 0) {
      if (snapshotModels?.[desired.id] !== void 0) continue;
      const checked = input.autoIncludeNew;
      const row = {
        id: desired.id,
        kind: checked ? "added" : "candidate",
        defaultChecked: checked,
        fields: addedFields(desired)
      };
      if (checked) diff.added.push(row);
      else diff.candidates.push(row);
      continue;
    }
    const snapshotFields = snapshotModels?.[desired.id];
    const { fields, conflicts } = updateFields({
      desired,
      current,
      snapshotFields,
      hasSnapshot: snapshotFields !== void 0,
      locks
    });
    if (fields.length === 0) continue;
    if (conflicts > 0) {
      diff.conflicts.push({ id: desired.id, kind: "conflict", defaultChecked: false, fields });
    } else {
      diff.updates.push({ id: desired.id, kind: "update", defaultChecked: true, fields });
    }
  }
  for (const current of input.current) {
    if (presentIds.has(current.id)) continue;
    diff.removed.push({ id: current.id, kind: "removed", defaultChecked: false, fields: [] });
  }
  return diff;
}

// src/host/updates.ts
var stores = /* @__PURE__ */ new WeakMap();
function store(ctx) {
  const plans = stores.get(ctx) ?? /* @__PURE__ */ new Map();
  stores.set(ctx, plans);
  for (const [key, plan] of plans) if (plan.expires <= Date.now()) plans.delete(key);
  return plans;
}
function clearPlans(ctx, routes) {
  if (!routes) {
    stores.delete(ctx);
    return;
  }
  const plans = stores.get(ctx);
  if (!plans) return;
  for (const [id, plan] of plans) if (routes.has(plan.diff.route)) plans.delete(id);
}
function draftPlan(origin, diff, desired, raw, data, binding) {
  const ids = new Set([...diff.candidates, ...diff.updates, ...diff.conflicts].map((m) => m.id));
  return {
    origin,
    observation: data.review?.observation,
    expires: Date.now() + 15 * 6e4,
    diff,
    desired: desired.filter((m) => ids.has(m.id)),
    rawDigest: digest(raw),
    ownership: ownership(data),
    bindingDigest: digest(binding)
  };
}
function remember(ctx, plan) {
  const plans = store(ctx);
  const id = plan.diff.planId = randomUUID4();
  const sameOrigin = [...plans].filter(([, p]) => p.origin === plan.origin);
  if (sameOrigin.length >= 64) plans.delete(sameOrigin[0][0]);
  const { temporaryCatalog, ...diff } = plan.diff;
  plans.set(id, structuredClone({ ...plan, diff }));
}
function ownership(data) {
  return digest([data.epoch, data.identity, data.owned, data.deleted, data.sourceScope]);
}
function toolPlan(ctx, route, planId) {
  const plan = planId && store(ctx).get(planId);
  if (!plan || plan.origin !== "tool" || plan.diff.route !== route) return;
  return { revision: plan.diff.revision, diff: structuredClone(plan.diff) };
}
function vendor(model, group) {
  if (group && group.access !== "binding") return model.canonicalId?.split("/")[0];
  return model.vendor;
}
function matches(model, group) {
  const policy = group?.policy;
  if (!policy || !["subscribe", "follow"].includes(policy.mode) || model.eligibility !== "eligible") return false;
  return (!policy.vendor || vendor(model, group) === policy.vendor) && (!policy.family || policy.family === model.family) && (!policy.capability || (policy.capability === "image" ? model.input?.includes("image") === true : model.reasoning === true));
}
function ignored(group, route, id, change, model) {
  return group?.ignores.some((rule) => {
    if (rule.routeId !== route) return false;
    if (rule.kind === "model") return rule.value === id;
    if (rule.kind === "change") return rule.value === change;
    if (rule.kind === "family") return rule.value === model?.family;
    return model && rule.value === vendor(model, group);
  });
}
function pendingAddition(group, model, pending) {
  return pending.has(model.modelId) && !model.configured && !model.deleted && matches(model, group) && !ignored(group, model.routeId, model.modelId, digest([model.modelId, "add"]), model);
}
function markRules(group, model) {
  model.subscriptionVendor = vendor(model, group);
  model.ignored = !!group?.ignores.length && !!ignored(
    group,
    model.routeId,
    model.modelId,
    model.configured ? "" : digest([model.modelId, "add"]),
    model
  );
}
function updatePresence(data, current) {
  const configured = new Set(current.map((m) => m.id));
  data.deleted = [.../* @__PURE__ */ new Set([...data.deleted, ...data.configured.filter((id) => !configured.has(id))])];
  data.configured = [...configured];
  data.pending = data.pending.filter((id) => !configured.has(id) && !data.deleted.includes(id));
}
function projectCatalog(binding, group, data, info, byId2, desired) {
  const configured = new Set(data.configured);
  const deleted = new Set(data.deleted);
  return {
    ...info,
    models: desired.map((m) => {
      const src = byId2.get(m.id);
      const vendor2 = src.vendor ?? (group && group.access !== "binding" ? src.owner : m.id.includes("/") ? m.id.split("/")[0] : ["opencode-go", "openrouter"].includes(binding.template) ? void 0 : binding.template);
      return {
        routeId: binding.route,
        modelId: m.id,
        name: m.fields.name,
        vendor: vendor2,
        canonicalId: src.canonicalId,
        family: src.family,
        version: src.version,
        releaseDate: src.releaseDate,
        api: src.api,
        input: src.input,
        eligibility: src.protocolUnverified ? "protocol-unverified" : src.nonChat ? "non-chat" : src.tools === false ? "tools-unsupported" : src.tools !== true ? "tools-unknown" : src.explicitEndpoint === false ? "endpoint-unknown" : "eligible",
        tools: src.tools,
        reasoning: src.reasoning?.supported,
        reasoningEfforts: src.reasoning?.efforts,
        provenance: m.provenance,
        unit: "USD/1M",
        quote: src.cost,
        quoteStatus: !src.cost ? src.unconfirmedPrice ? "unknown" : "missing" : [src.cost, ...src.cost.tiers ?? []].every((p) => !p.input && !p.output && !p.cacheRead && !p.cacheWrite) ? "free" : "quoted",
        configured: configured.has(m.id),
        deleted: deleted.has(m.id),
        pending: false
      };
    })
  };
}
function compute(bindings, group, data, diff, source, desired, current, args) {
  const binding = bindings[diff.route];
  const byId2 = new Map(source.map((m) => [m.id, m]));
  const pending = new Set(data.pending);
  const catalog = projectCatalog(binding, group, data, diff.catalog, byId2, desired);
  for (const model of catalog.models) {
    const id = model.modelId;
    if (!args.modelId && !Object.hasOwn(data.seen, id)) {
      if (data.size && !model.configured && !model.deleted && matches(model, group)) pending.add(id);
      data.seen[id] = diff.fetchedAt;
    }
    model.firstSeen = data.seen[id];
    model.pending = pendingAddition(group, model, pending);
    markRules(group, model);
  }
  if (!args.modelId) {
    data.size = source.length;
    data.pending = [...pending];
  }
  populateDiff(bindings, group, data, diff, catalog, desired, current, args, byId2);
  return catalog;
}
function populateDiff(bindings, group, data, diff, catalog, desired, current, args, source) {
  const binding = bindings[diff.route];
  const fields = group?.policy.fields;
  const models = new Map(catalog.models.map((m) => [m.modelId, m]));
  const otherApis = new Set(group?.members.filter((m) => m.routeId !== diff.route).map((m) => bindings[m.routeId]?.api));
  const selected = (id) => !args.modelId || args.modelId === id;
  const rows = computeDiff({
    current: current.filter((m) => selected(m.id)),
    presentIds: new Set(models.keys()),
    desired: desired.filter((m) => selected(m.id) && models.get(m.id)?.eligibility === "eligible"),
    snapshot: { at: "", models: args.discover ? {} : data.owned },
    locks: binding.locks,
    autoIncludeNew: false
  });
  for (const row of rows.candidates) {
    const model = models.get(row.id);
    if (!args.discover && !model.pending || binding.locks.some((lock) => lock.startsWith(row.id + "/"))) continue;
    const src = source?.get(row.id);
    row.changeId = digest([row.id, "add"]);
    row.tools = model.tools;
    row.explicitEndpoint = src?.explicitEndpoint;
    if (src?.goEndpoints?.some((e) => otherApis.has(e.api)) || src?.endpoints?.includes("/api/v1/chat/completions") && otherApis.has("openai-completions") || src?.endpoints?.includes("/api/v1/messages") && otherApis.has("anthropic-messages")) {
      row.requiresRouteChoice = true;
    }
    if (args.discover && model.ignored) row.ignored = true;
    if (args.discover && group && !model.deleted && !model.ignored && Object.values(model.provenance).every((p) => p === "source" || p === "template")) {
      row.quickAdd = true;
    }
    diff.candidates.push(row);
  }
  if (args.discover) return;
  const include = (row) => {
    row.tools = models.get(row.id)?.tools;
    row.fields = row.fields.filter((f) => (fields?.[fieldRule(f)] ?? fields?.[f.field]) !== "ignore");
    row.changeId = digest([row.id, row.kind, row.fields]);
    for (const field of row.fields) field.baseline = data.owned[row.id]?.[field.field];
    return (row.fields.length > 0 || row.kind === "removed") && !ignored(group, binding.route, row.id, row.changeId, models.get(row.id));
  };
  diff.updates = rows.updates.filter(include);
  diff.conflicts = rows.conflicts.filter(include);
  if (fields?.missing !== "ignore") diff.removed = rows.removed.filter((row) => !binding.locks.some((lock) => lock.startsWith(row.id + "/")) && include(row));
}
function indexSiblings(ctx, targets, bindings, group, route, doc, observation, catalog) {
  for (const { routeId } of group.members) {
    const peer = bindings[routeId];
    if (routeId === route || !peer || scopeOf(peer, group).doc !== doc) continue;
    const ids = new Set(userModels(ctx, routeId).map((m) => m.id));
    try {
      const match = matchCatalog(observation, peer, catalog, group.access !== "binding", ids);
      if (match.issues.some((issue) => issue.reason !== "protocol-unverified")) continue;
      for (const model of match.source) ids.add(model.id);
      targets.set(routeId, ids);
    } catch {
    }
  }
}
function resolveAdditions(diff, binding, group, targets) {
  const peers = group?.members.filter((m) => m.routeId !== diff.route).map((m) => targets.get(m.routeId)) ?? [];
  const candidates = diff.candidates;
  diff.candidates = [];
  for (const row of candidates) {
    if (peers.some((ids) => !ids || ids.has(row.id))) row.requiresRouteChoice = true;
    if (row.requiresRouteChoice) delete row.quickAdd;
    if (binding.autoIncludeNew && !diff.scope?.discover && !row.requiresRouteChoice) {
      diff.added.push({ ...row, kind: "added", defaultChecked: true });
    } else diff.candidates.push(row);
  }
}
function fieldRule(f) {
  return (f.field === "contextWindow" || f.field === "maxTokens") && typeof f.old === "number" && typeof f.new === "number" && f.new < f.old ? "shrink" : f.field;
}
function updatePrices(ctx, binding, policy, prices, source, diff, args) {
  if (policy?.fields?.price === "ignore" || diff.catalog?.access === "go-account") return;
  const overrides = readPriceOverrides(ctx)[binding.route] ?? {};
  const relevant = new Set(userModels(ctx, binding.route).map((m) => m.id));
  if (!args.discover) for (const row of [...diff.added, ...diff.candidates]) relevant.add(row.id);
  const snapshot2 = prices.routes[binding.route];
  const old = snapshot2?.models ?? {};
  const models = args.modelId ? { ...old } : {};
  const legacyAt = args.modelId ? snapshot2?.legacyAt : void 0;
  for (const model of source) {
    if (args.modelId && args.modelId !== model.id) continue;
    if (model.protocolUnverified) {
      const previous2 = old[model.id];
      if (previous2) models[model.id] = previous2;
      continue;
    }
    const price = model.cost;
    if (!price) continue;
    models[model.id] = price;
    if (legacyAt && policy?.fields?.price !== "confirm") delete legacyAt[model.id];
    if (!args.modelId && !relevant.has(model.id)) continue;
    const previous = old[model.id];
    if ((previous || policy?.fields?.price === "confirm") && !deepEqual2(previous, price)) {
      diff.priceChanges.push({ id: model.id, old: previous, new: price, overridden: !!(overrides[model.id] ?? binding.priceOverrides[model.id]) });
    }
  }
  if (policy?.fields?.price === "confirm") {
    diff.priceConfirmation = true;
  } else {
    prices.routes[binding.route] = { fetchedAt: diff.fetchedAt, online: true, models, legacyAt };
  }
}
async function catalogList(ctx, args) {
  const { route } = args;
  const view = checkReviewedVersion(ctx, args) ?? settingsView(ctx);
  const state = await readState(ctx);
  const group = groupFor(view.config, route);
  const data = state.routes[route];
  const binding = readBindings(ctx)[route];
  if (!binding || !data?.catalog || data.identity !== routeIdentity(ctx, route) || data.catalog.sourceScope !== scopeOf(binding, group).sourceScope) return null;
  if (group) await authorized(ctx, state, group);
  checkVersion(ctx, view);
  return localCatalog(ctx, route, data, data.catalog, group);
}
function localCatalog(ctx, route, data, catalog, group, display = true) {
  const ids = new Set(userModels(ctx, route).map((m) => m.id));
  const pending = new Set(data.pending);
  const deleted = new Set(data.deleted);
  return { ...catalog, writtenAt: data.writtenAt, models: catalog.models.map((m) => {
    const model = { ...m, configured: ids.has(m.modelId), deleted: deleted.has(m.modelId) };
    model.pending = pendingAddition(group, model, pending);
    markRules(group, model);
    const mapping = display && group?.mappings.find((r) => r.routeId === route && r.modelId === m.modelId);
    if (mapping) model.canonicalId = mapping.canonicalId;
    return model;
  }) };
}
async function publicCatalog(ctx, args, signal = new AbortController().signal) {
  const { groupId } = args;
  const version = checkReviewedVersion(ctx, args) ?? settingsView(ctx);
  const group = version.config.groups.find((g) => g.groupId === groupId);
  if (!group || group.access !== "go-account") invalid();
  const bindings = readBindings(ctx);
  const first = bindings[group.members[0]?.routeId ?? ""];
  if (!first) invalid();
  const scope = { ...group, access: "go-public" };
  const check = async () => {
    signal.throwIfAborted();
    await authorized(ctx, await readState(ctx), group);
    checkVersion(ctx, version);
    return void 0;
  };
  await check();
  const catalog = await loadTemplateCatalog(ctx).catch(() => void 0);
  if (!catalog) throw new RpcError("models-helper/template-unavailable", "模板不可用");
  const attemptedAt = iso(Date.now());
  let observation;
  try {
    observation = await fetchCatalog(ctx, first, scope, check, signal);
  } catch (error) {
    signal.throwIfAborted();
    if (error instanceof RpcError) throw error;
    if (error?.name === "AbortError") stale();
    const prior = await cachedPublic(ctx, first, scope);
    if (!prior) throw new RpcError("models-helper/source-failed", "无法读取公开目录");
    observation = {
      models: prior.models,
      fetchedAt: prior.fetchedAt,
      online: false,
      staleReason: String(error).match(/HTTP \d+|incomplete|source-conflict/)?.[0] ?? "offline"
    };
  }
  await check();
  return scope.members.map(({ routeId }) => {
    const binding = bindings[routeId];
    const data = emptyRoute(routeIdentity(ctx, routeId));
    data.configured = userModels(ctx, routeId).map((m) => m.id);
    const info = {
      access: scope.access,
      sourceScope: scopeOf(binding, scope).sourceScope,
      endpoint: GO_MODELS_URL,
      source: binding.source,
      provider: binding.template,
      attemptedAt,
      fetchedAt: iso(observation.fetchedAt),
      online: observation.online,
      complete: false,
      reason: observation.staleReason
    };
    try {
      const { source, templates, issues } = matchCatalog(observation, binding, catalog, true, new Set(data.configured));
      if (issues.length) info.issues = issues;
      info.reason ??= issues.find((i) => i.reason !== "protocol-unverified")?.reason;
      if (!info.reason) {
        info.complete = true;
        info.validatedAt = iso(Date.now());
      }
      const desired = planGroup({
        api: binding.api,
        sourceModels: source,
        templateModels: templates,
        existingCompat: effectiveProfile(ctx, routeId)?.compat ?? {}
      }).models.filter((m) => !m.templateOnly);
      const view = projectCatalog(binding, scope, data, info, new Map(source.map((m) => [m.id, m])), desired);
      for (const model of view.models) markRules(scope, model);
      return { ...view, routeId };
    } catch (error) {
      return {
        ...info,
        routeId,
        models: [],
        complete: false,
        reason: String(error).match(/empty|source-conflict|template-missing/)?.[0] ?? "incomplete"
      };
    }
  });
}
function reviewFields(data, catalog, desired, args) {
  const known = /* @__PURE__ */ new Set([...data.configured, ...data.pending]);
  const fields = new Map(desired.map((m) => [m.id, m.fields]));
  const previous = data.review?.sourceScope === catalog.sourceScope ? data.review.models : {};
  data.review = {
    observation: randomUUID4(),
    sourceScope: catalog.sourceScope,
    validatedAt: catalog.validatedAt,
    models: Object.fromEntries([...known].filter((id) => !args.modelId || args.modelId === id || Object.hasOwn(previous, id)).map((id) => [id, fields.get(id) ?? null]))
  };
}
async function pendingUpdates(ctx) {
  const view = settingsView(ctx);
  const state = await readState(ctx);
  const bindings = readBindings(ctx);
  const results = [];
  const allowed = /* @__PURE__ */ new Map();
  let prices;
  for (const [route, binding] of Object.entries(bindings)) {
    const data = state.routes[route];
    const group = groupFor(view.config, route);
    if (!data?.catalog || data.identity !== routeIdentity(ctx, route) || data.catalog.sourceScope !== scopeOf(binding, group).sourceScope || readOnly(ctx, route, binding)) continue;
    if (group && !allowed.has(group)) allowed.set(group, await authorized(ctx, state, group).then(() => true, () => false));
    if (group && !allowed.get(group)) continue;
    const catalog = localCatalog(ctx, route, data, data.catalog, group, false);
    const { models, ...info } = catalog;
    const diff = {
      route,
      api: binding.api,
      baseURL: binding.baseURL,
      source: binding.source,
      template: binding.template,
      revision: view.llmRevision,
      policyRevision: view.revision,
      fetchedAt: info.fetchedAt ?? "",
      online: info.online,
      added: [],
      candidates: [],
      conflicts: [],
      removed: [],
      updates: [],
      priceChanges: [],
      locked: binding.locks,
      catalog: info
    };
    results.push(diff);
    if (!info.complete) {
      diff.error = diff.staleReason = info.reason ?? "incomplete";
      diff.errorCode = info.reason === "template-missing" ? "models-helper/template-unavailable" : "models-helper/source-failed";
      continue;
    }
    const review = data.review?.sourceScope === info.sourceScope && data.review.validatedAt === info.validatedAt ? data.review.models : {};
    const current = userModels(ctx, route).filter((m) => Object.hasOwn(review, m.id));
    const desired = models.filter((m) => m.pending || m.configured && review[m.modelId]).map((m) => ({
      id: m.modelId,
      fields: review[m.modelId] ?? {},
      provenance: m.provenance,
      inTemplate: false,
      templateOnly: false
    }));
    populateDiff(bindings, group, data, diff, catalog, desired, current, {});
    resolveAdditions(diff, binding, group, /* @__PURE__ */ new Map());
    if (group?.policy.fields?.price === "confirm" && info.access !== "go-account") {
      prices ??= await readPriceFile(ctx);
      updatePrices(
        ctx,
        binding,
        group.policy,
        prices,
        models.map((m) => ({ id: m.modelId, cost: m.quote, protocolUnverified: m.eligibility === "protocol-unverified" })),
        diff,
        {}
      );
    }
  }
  checkVersion(ctx, view);
  return { results };
}
async function bindingDiff(ctx, args, origin = "ui", signal = new AbortController().signal, preflight) {
  const view = checkReviewedVersion(ctx, args) ?? settingsView(ctx);
  const { config } = view;
  const bindings = readBindings(ctx);
  if (args.modelId !== void 0 && (!safeId(args.modelId) || !args.route) || args.route !== void 0 && (!safeId(args.route) || args.groupId !== void 0) || args.discover !== void 0 && typeof args.discover !== "boolean") invalid();
  if (args.route && !bindings[args.route]) throw new RpcError("models-helper/not-bound", "尚未绑定参数来源");
  const requested = config.groups.find((g) => g.groupId === args.groupId);
  if (args.groupId !== void 0 && !requested) invalid();
  const routes = args.route ? [args.route] : requested?.members.map((m) => m.routeId) ?? Object.keys(bindings);
  const catalog = await loadTemplateCatalog(ctx).catch(() => void 0);
  const results = [];
  const drafts = [];
  const targets = /* @__PURE__ */ new Map();
  const memo = /* @__PURE__ */ new Map();
  const state = await exclusive(ctx, async () => {
    const data = await readState(ctx);
    checkVersion(ctx, view);
    await recover(ctx, data);
    await observeDetached(ctx, data, config);
    return data;
  });
  for (const route of routes) {
    signal.throwIfAborted();
    const binding = bindings[route];
    if (!binding) continue;
    if (!safeId(route)) invalid();
    const group = groupFor(config, route);
    const { access, sourceScope, doc } = scopeOf(binding, group);
    const info = {
      access,
      sourceScope,
      source: binding.source,
      provider: binding.template,
      endpoint: access !== "binding" ? GO_MODELS_URL : binding.source.kind === "openrouter" ? OPENROUTER_MODELS_URL : MODELS_DEV_URL,
      attemptedAt: iso(Date.now()),
      online: false,
      complete: false
    };
    const diff = {
      route,
      api: binding.api,
      baseURL: binding.baseURL,
      source: binding.source,
      template: binding.template,
      scope: { route: args.route, modelId: args.modelId, groupId: args.groupId, discover: args.discover },
      revision: view.llmRevision,
      policyRevision: view.revision,
      fetchedAt: "",
      online: false,
      added: [],
      candidates: [],
      conflicts: [],
      removed: [],
      updates: [],
      priceChanges: [],
      locked: binding.locks,
      catalog: info
    };
    results.push(diff);
    const authorize = async () => {
      signal.throwIfAborted();
      checkVersion(ctx, view);
      if (readOnly(ctx, route, binding)) stale();
      if (group) validatePolicy(group.policy);
      if (origin === "background" && (state.authority !== digest(config) || !config.enabled || !group || group.policy.mode === "manual")) stale();
      const key = group && await authorized(ctx, await readState(ctx), group);
      checkVersion(ctx, view);
      return key;
    };
    let observation;
    let reason;
    try {
      await authorize();
      if (preflight && route === args.route) {
        if (group) stale();
        memo.set(doc, Promise.resolve(preflight));
      }
      if (!memo.has(doc)) memo.set(doc, fetchCatalog(ctx, binding, group, authorize, signal));
      observation = await memo.get(doc);
      info.online = diff.online = observation.online;
      info.fetchedAt = diff.fetchedAt = iso(observation.fetchedAt);
      if (!observation.online) reason = observation.staleReason?.match(/HTTP \d+/)?.[0] ?? "offline";
    } catch (error) {
      signal.throwIfAborted();
      if (error instanceof RpcError) {
        diff.error = info.reason = "unavailable";
        diff.errorCode = effectiveProfile(ctx, route) ? "models-helper/unavailable" : "models-helper/route-missing";
        continue;
      }
      reason = String(error).match(/HTTP \d+|incomplete|source-conflict/)?.[0] ?? "offline";
      observation = { models: [], online: false, fetchedAt: 0 };
    }
    await exclusive(ctx, async () => {
      const latest = await readState(ctx);
      await recover(ctx, latest);
      checkVersion(ctx, view);
      if (group) await authorized(ctx, latest, group);
      signal.throwIfAborted();
      const identity = routeIdentity(ctx, route);
      let data = latest.routes[route];
      if (!data || data.identity !== identity) {
        data = latest.routes[route] = emptyRoute(identity);
        const clone2 = (await readSnapshotFile(ctx)).routes[route];
        if (clone2 && clone2.identity === identity) {
          data.owned = clone2.models;
          data.configured = Object.keys(clone2.models);
        }
      }
      const current = userModels(ctx, route);
      if (data.sourceScope !== sourceScope) {
        Object.assign(data, { sourceScope, catalog: void 0, review: void 0, seen: {}, pending: [], size: void 0, validatedAt: void 0 });
      }
      updatePresence(data, current);
      info.validatedAt = data.validatedAt;
      info.writtenAt = data.writtenAt;
      const previous = data.catalog;
      let matched;
      try {
        if (!catalog) throw new Error("template-missing");
        matched = matchCatalog(observation, binding, catalog, access !== "binding", new Set(data.configured));
        if (matched.issues.length) {
          info.issues = matched.issues;
          reason ??= matched.issues.find((issue) => issue.reason !== "protocol-unverified")?.reason;
        }
        if (data.size && matched.source.length < data.size * 0.75) reason ??= "shrink";
      } catch (error) {
        reason ??= String(error).match(/empty|source-conflict|template-missing/)?.[0] ?? "incomplete";
      }
      const desiredModels = (match) => planGroup({
        api: binding.api,
        sourceModels: match.source,
        templateModels: match.templates,
        existingCompat: effectiveProfile(ctx, route)?.compat ?? {}
      }).models.filter((m) => !m.templateOnly);
      if (reason || !matched) {
        diff.staleReason = info.reason = reason ?? "incomplete";
        const fetchedAt = info.fetchedAt;
        info.fetchedAt = data.validatedAt ? previous?.fetchedAt : void 0;
        diff.fetchedAt = info.fetchedAt ?? "";
        diff.error = info.reason;
        diff.errorCode = reason === "template-missing" ? "models-helper/template-unavailable" : "models-helper/source-failed";
        if (!data.validatedAt && access === "binding" && info.online && matched?.issues.length) {
          data.catalog = projectCatalog(
            binding,
            group,
            data,
            { ...info, fetchedAt },
            new Map(matched.source.map((m) => [m.id, m])),
            desiredModels(matched)
          );
        } else data.catalog = { ...info, models: previous?.models ?? [] };
      } else {
        const { source } = matched;
        const desired = desiredModels(matched);
        info.validatedAt = data.validatedAt = iso(Date.now());
        info.complete = true;
        const result = compute(bindings, group, data, diff, source, desired, current, args);
        if (group && group.members.length > 1) {
          targets.set(route, /* @__PURE__ */ new Set([...data.configured, ...source.map((m) => m.id)]));
          if (args.route && diff.candidates.length && catalog) {
            indexSiblings(ctx, targets, bindings, group, route, doc, observation, catalog);
          }
        }
        if (!observation.noStore) {
          const prices = await readPriceFile(ctx);
          updatePrices(ctx, binding, group?.policy, prices, source, diff, args);
          data.catalog = result;
          reviewFields(data, result, desired, args);
          signal.throwIfAborted();
          checkVersion(ctx, view);
          if (!diff.priceConfirmation && access !== "go-account" && group?.policy.fields?.price !== "ignore") await writePriceFile(ctx, prices);
        } else {
          data.catalog = void 0;
          data.review = void 0;
          if (origin === "ui" && args.discover) diff.temporaryCatalog = localCatalog(ctx, route, data, result, group);
        }
        drafts.push(draftPlan(origin, diff, desired, current, data, binding));
      }
      checkVersion(ctx, view);
      signal.throwIfAborted();
      await saveState(ctx, latest);
    });
  }
  for (const plan of drafts) {
    const { route } = plan.diff;
    const group = groupFor(config, route);
    resolveAdditions(plan.diff, bindings[route], group, targets);
    if (args.discover && (origin !== "ui" || !group || !isDeclared(ctx, route) || group.members.some((m) => !drafts.some((p) => p.diff.route === m.routeId && !p.diff.temporaryCatalog)))) {
      for (const row of plan.diff.candidates) delete row.quickAdd;
    }
    remember(ctx, plan);
  }
  return { results };
}
function checkAdditionTargets(state, group, diff, selection, quick = false) {
  const ids = new Set(selection.filter((row) => row.mode === "add").map((row) => row.id));
  if (!quick && !ids.size) return;
  const valid2 = quick ? diff.scope?.discover && selection.length === 1 && diff.candidates.some((row) => row.quickAdd && ids.has(row.id)) : diff.scope?.groupId === group?.groupId && !diff.scope?.discover;
  if (!group || !valid2 || diff.candidates.some((row) => row.requiresRouteChoice && ids.has(row.id))) {
    throw new RpcError("models-helper/selection-invalid", "新增模型需要确认目标路由");
  }
  for (const { routeId, identity } of group.members) {
    if (routeId === diff.route) continue;
    const peer = state.routes[routeId];
    if (!peer || peer.identity !== identity || !peer.catalog?.complete || peer.configured.some((id) => ids.has(id)) || peer.catalog.models.some((m) => ids.has(m.modelId))) stale();
  }
}
function applyPlans(ctx, args, origin = "ui", signal) {
  return exclusive(ctx, async () => {
    const state = await readState(ctx);
    await recover(ctx, state);
    const view = settingsView(ctx);
    const bindings = readBindings(ctx);
    const updates = /* @__PURE__ */ new Map();
    const plans = store(ctx);
    if (!Array.isArray(args.plans) || !args.plans.length) invalid();
    const guard = async () => {
      signal?.throwIfAborted();
      for (const { route, planId } of args.plans) {
        const plan = planId && plans.get(planId);
        if (!plan || plan.origin !== origin || plan.diff.route !== route || plan.expires <= Date.now())
          throw new RpcError("models-helper/refresh-required", "请重新检查更新");
        const data = state.routes[route];
        const group = groupFor(view.config, route);
        if (!data || plan.ownership !== ownership(data) || plan.diff.revision !== view.llmRevision || plan.diff.policyRevision !== view.revision || !bindings[route] || plan.bindingDigest !== digest(bindings[route]) || digest(userModels(ctx, route)) !== plan.rawDigest || readOnly(ctx, route, bindings[route]) || routeIdentity(ctx, route) !== data.identity) stale();
        if (group) await authorized(ctx, state, group);
        const planned = updates.get(route);
        if (planned) {
          const kept = new Set(planned.map((m) => m.id));
          if (userModels(ctx, route).some((m) => !kept.has(m.id) && !removalSafe(ctx, route, m.id))) stale();
        }
        if (origin === "background" && (state.authority !== digest(view.config) || !group || !view.config.enabled || group.policy.mode === "manual" || !data.catalog?.complete || data.validatedAt !== plan.diff.catalog?.validatedAt)) stale();
        if (group?.access === "go-account" && data.catalog && !data.catalog.complete) stale();
      }
      signal?.throwIfAborted();
      checkVersion(ctx, view);
    };
    await guard();
    for (const { route, planId, revision, selection, quickAdd } of args.plans) {
      const plan = plans.get(planId);
      if (revision !== plan.diff.revision) stale();
      if (updates.has(route) || !Array.isArray(selection) || !selection.length || new Set(selection.map((r) => r?.id)).size !== selection.length || selection.some((r) => !r) || selectionProblem(plan.diff, selection) || selection.some((r) => r.mode === "remove" && (origin === "background" || !removalSafe(ctx, route, r.id)))) {
        throw new RpcError("models-helper/selection-invalid", "选择不在计划内");
      }
      if (quickAdd !== void 0) {
        if (quickAdd !== true || args.plans.length !== 1 || origin !== "ui") invalid();
        const data = state.routes[route];
        if (!isDeclared(ctx, route) || !data.catalog?.complete || data.validatedAt !== plan.diff.catalog?.validatedAt || !plan.observation || data.review?.observation !== plan.observation) stale();
        checkAdditionTargets(state, groupFor(view.config, route), plan.diff, selection, true);
      } else if (origin === "background") checkAdditionTargets(state, groupFor(view.config, route), plan.diff, selection);
      const models = applySelection(userModels(ctx, route), plan.desired, selection);
      if (!models.length) throw new RpcError("models-helper/empty-route", "不能移除最后一个模型");
      updates.set(route, models);
    }
    const result = await commit(ctx, state, origin, updates, view, guard);
    for (const { planId } of args.plans) plans.delete(planId);
    return result;
  });
}
async function bindingApply(ctx, args, origin = "ui") {
  const result = await applyPlans(ctx, { plans: [args] }, origin);
  const row = result.results[0];
  if (row.errorCode) throw new RpcError(row.errorCode, "写入不完整，请查看历史", { batchId: result.batchId, ...row });
  return {
    route: args.route,
    changed: row.changed,
    revision: result.revision,
    ...result.batchId ? { batchId: result.batchId } : {}
  };
}
function confirmPrices(ctx, { planId }) {
  return exclusive(ctx, async () => {
    const plan = store(ctx).get(planId);
    if (!plan || plan.origin !== "ui" || !plan.diff.priceConfirmation) invalid();
    const { route, revision, policyRevision, catalog, priceChanges } = plan.diff;
    const version = { revision: policyRevision, llmRevision: revision };
    const { config } = checkVersion(ctx, version);
    const data = await readState(ctx);
    const current = data.routes[route];
    const group = groupFor(config, route);
    if (!group || !current || !catalog || !current.catalog?.complete || digest(catalog) !== digest({ ...current.catalog, models: void 0 })) stale();
    await authorized(ctx, data, group);
    const prices = await readPriceFile(ctx);
    const models = prices.routes[route]?.models ?? {};
    const legacyAt = prices.routes[route]?.legacyAt;
    for (const change of priceChanges) {
      if (!deepEqual2(change.old, models[change.id]) || !change.new || !deepEqual2(current.catalog.models.find((m) => m.modelId === change.id)?.quote, change.new)) stale();
      models[change.id] = change.new;
      if (legacyAt) delete legacyAt[change.id];
    }
    prices.routes[route] = { fetchedAt: plan.diff.fetchedAt, online: true, models, legacyAt };
    checkVersion(ctx, version);
    await writePriceFile(ctx, prices);
    return { changed: priceChanges.length };
  });
}

// src/host/scheduler.ts
function automatic(diff, policy) {
  if (!diff.catalog?.complete || !diff.online || diff.error || !diff.planId || policy.mode === "manual") return [];
  const rows = [];
  const go = diff.catalog.access === "go-public" || diff.catalog.access === "go-account";
  for (const model of diff.updates) {
    if (model.tools !== true) continue;
    const fields = model.fields.filter((f) => {
      if (f.new === void 0 || f.protected || f.provenance === "inferred" || f.provenance === "same") return false;
      if (go && f.field === "reasoningEfforts" && f.provenance !== "source") return false;
      const kind = fieldRule(f);
      const lowRisk = kind === "name" || kind === "contextWindow" || kind === "maxTokens";
      if ((policy.fields?.[kind] ?? (lowRisk ? "auto" : "confirm")) !== "auto") return false;
      if (kind === "name" && (typeof f.new !== "string" || !f.new.trim())) return false;
      return true;
    }).map((f) => f.field);
    if (fields.length) rows.push({ id: model.id, mode: "update", fields });
  }
  if (policy.mode !== "maintain" && policy.additions === "add") {
    for (const model of [...diff.added, ...diff.candidates]) {
      if (model.tools !== true || model.requiresRouteChoice) continue;
      if (go && (!model.explicitEndpoint || model.fields.some((f) => f.field === "reasoningEfforts" && f.provenance !== "source"))) continue;
      if (!model.changeId || model.fields.some((f) => f.provenance === "inferred" || f.provenance === "same" || f.new === void 0 || (policy.fields?.[f.field] ?? "auto") !== "auto")) continue;
      const required = ["contextWindow", "maxTokens", "input"];
      if (!required.every((name2) => model.fields.some((f) => f.field === name2 && f.provenance === "source"))) continue;
      rows.push({ id: model.id, mode: "add" });
    }
  }
  return rows;
}
async function synchronize(ctx, group, signal) {
  const state = await readState(ctx);
  const { config } = settingsView(ctx);
  if (state.authority !== digest(config) || !config.enabled || !config.groups.some((g) => g.groupId === group.groupId && g.generation === group.generation)) return false;
  validatePolicy(group.policy);
  await authorized(ctx, state, group);
  const bindings = readBindings(ctx);
  for (const { routeId } of group.members) {
    const ref = effectiveProfile(ctx, routeId)?.apiKeyEnv;
    if (!bindings[routeId] || !ref || !(await ctx.get("credentials")?.resolve(ref))?.value) return false;
  }
  signal.throwIfAborted();
  if (digest(settingsView(ctx).config) !== digest(config)) return false;
  const { results } = await bindingDiff(ctx, { groupId: group.groupId }, "background", signal);
  if (!results.length || results.length !== group.members.length || results.some((diff) => !diff.catalog?.complete || !diff.planId)) return false;
  const plans = [];
  for (const diff of results) {
    const selection = automatic(diff, group.policy);
    if (selection.length) plans.push({ route: diff.route, revision: diff.revision, planId: diff.planId, selection });
  }
  if (!plans.length) return true;
  const applied = await applyPlans(ctx, { plans }, "background", signal);
  return applied.results.every((r) => !r.errorCode);
}
var hour = 36e5;
async function runDue(ctx, signal) {
  if (signal.aborted || !settingsView(ctx).config.enabled) return;
  const release = await lease(ctx, "scheduler");
  if (!release) return;
  try {
    const { config } = settingsView(ctx);
    for (const group of config.groups) {
      if (signal.aborted || digest(settingsView(ctx).config) !== digest(config)) return;
      if (!config.enabled || group.policy.mode === "manual") continue;
      const previous = (await readState(ctx)).timers[group.generation];
      const due = previous?.failures ? previous.next : previous?.success === void 0 ? 0 : previous.success + config.intervalHours * hour;
      if (due > Date.now()) continue;
      const success = await synchronize(ctx, group, signal).catch(() => false);
      if (signal.aborted && !success) return;
      await exclusive(ctx, async () => {
        const data = await readState(ctx);
        if (data.authority !== digest(config) || !data.verifiers[group.generation]) return;
        const now = Date.now();
        const failures = success ? 0 : (previous?.failures ?? 0) + 1;
        data.timers[group.generation] = {
          success: success ? now : previous?.success,
          failures,
          next: now + (success ? config.intervalHours * hour : Math.min(24 * hour, 3e5 * 2 ** Math.min(9, failures - 1)))
        };
        await saveState(ctx, data);
      });
    }
  } finally {
    await release();
  }
}
function startScheduler(ctx) {
  let closed = false;
  let controller;
  let work;
  let timer;
  const cancel = () => controller?.abort();
  const tick = () => {
    if (closed || work) return;
    controller = new AbortController();
    work = runDue(ctx, controller.signal).catch(() => {
      if (!closed && !controller?.signal.aborted) ctx.logger.warn("models-helper: scheduled sync unavailable");
    }).finally(() => {
      work = void 0;
      if (!closed) timer = setTimeout(tick, 6e4);
    });
  };
  const reconcile = () => exclusive(ctx, async () => {
    if (closed) return;
    const state = await readState(ctx);
    await recover(ctx, state);
    await observeDetached(ctx, state, settingsView(ctx).config);
  }).catch(() => {
    if (!closed) ctx.logger.warn("models-helper: local state unavailable");
  });
  const off = ctx.on("settings/document-updated", (ns) => {
    if (ns === selfNamespace(ctx) || ns === "llm-pi-ai") cancel();
    if (ns === "llm-pi-ai") void reconcile();
  });
  const offKeys = ctx.on("credentials/reference-updated", cancel);
  void reconcile();
  timer = setTimeout(tick, 5e3);
  return {
    cancel,
    async dispose() {
      closed = true;
      clearTimeout(timer);
      off();
      offKeys();
      cancel();
      await work;
    }
  };
}

// src/host/preferences.ts
import { readFile as readFile6 } from "node:fs/promises";
import { join as join7 } from "node:path";

// src/shared/preferences.ts
function emptyPreferences() {
  return { version: 1, enhanced: false, favorites: [], recent: [], hidden: [] };
}
function modelKey(ref) {
  return JSON.stringify([ref.routeId, ref.modelId]);
}

// src/host/preferences.ts
var path = (ctx) => join7(dataDir(ctx), "preferences.json");
function valid(ref) {
  return ref && safeId(ref.routeId) && safeId(ref.modelId);
}
async function readPreferences(ctx) {
  try {
    const p = JSON.parse(await readFile6(path(ctx), "utf8"));
    if (p.version !== 1 || typeof p.enhanced !== "boolean" || p.lastGroup !== void 0 && !safeId(p.lastGroup) || ![p.favorites, p.recent, p.hidden].every((list) => Array.isArray(list) && list.every(valid))) invalid();
    return p;
  } catch (error) {
    if (error.code === "ENOENT") return emptyPreferences();
    throw new RpcError("models-helper/unavailable", "偏好不可用，请检查数据版本");
  }
}
function changePreference(ctx, change) {
  return exclusive(ctx, async () => {
    const p = await readPreferences(ctx);
    if (!change) invalid();
    if (change.kind === "group") {
      if (!safeId(change.groupId)) invalid();
      p.lastGroup = change.groupId;
    } else {
      if (typeof change.enabled !== "boolean") invalid();
      if (change.kind === "enhanced") p.enhanced = change.enabled;
      else {
        if (!["favorite", "recent", "hide"].includes(change.kind) || !valid(change.ref)) invalid();
        const list = change.kind === "favorite" ? "favorites" : change.kind === "hide" ? "hidden" : "recent";
        const { routeId, modelId } = change.ref;
        p[list] = p[list].filter((row) => modelKey(row) !== modelKey(change.ref));
        if (change.enabled) p[list].unshift({ routeId, modelId });
        if (list === "recent") p.recent = p.recent.slice(0, 20);
      }
    }
    await writeJson(path(ctx), p);
    return p;
  });
}

// src/host/actions.ts
import { join as join8 } from "node:path";
import { randomUUID as randomUUID5 } from "node:crypto";
var PROTOCOLS = ["anthropic-messages", "openai-completions", "openai-responses", "google-generative-ai"];
var PROTOCOL_SUFFIX = {
  "anthropic-messages": "anthropic",
  "openai-completions": "chat",
  "openai-responses": "responses",
  "google-generative-ai": "gemini"
};
var PROTOCOL_LABEL = {
  "anthropic-messages": "Anthropic",
  "openai-completions": "Chat",
  "openai-responses": "Responses",
  "google-generative-ai": "Gemini"
};
var AUTO_INCLUDE_LIMIT = 80;
var CLONE_CACHE_MS = 15 * 6e4;
function isProtocol(value) {
  return typeof value === "string" && PROTOCOLS.includes(value);
}
function routeIdOk(value) {
  return safeId(value) && /^[a-z0-9][a-z0-9._-]*$/.test(value);
}
async function resolveCredential(credentials, ref) {
  try {
    const hit = await credentials.resolve(ref);
    return typeof hit?.value === "string" && hit.value.length > 0 ? hit.value : void 0;
  } catch {
    return void 0;
  }
}
function cacheDirOf(ctx) {
  return join8(dataDir(ctx), "cache");
}
async function writeBindings(ctx, bindings) {
  const settings = ctx.get("settings");
  const ns = selfNamespace(ctx);
  if (settings === void 0 || ns === void 0) throw new RpcError("models-helper/unavailable", "the plugin settings namespace is unavailable");
  const ops = bindings.map((binding) => ({ op: "set", path: ["bindings", binding.route], value: binding }));
  const view = settingsView(ctx);
  if (bindings.some((b) => readBindings(ctx)[b.route])) invalid();
  await settings.mutate(ns, ops, view.revision);
}
async function loadSource(ctx, source, options = {}) {
  const force = options.force === true;
  const dir = cacheDirOf(ctx);
  let loaded;
  try {
    if (source.kind === "openrouter") {
      const snapshot2 = await readOpenRouter(dir, { force, signal: options.signal });
      loaded = {
        source,
        label: "OpenRouter API",
        models: snapshot2.models.filter((model) => model.api !== void 0 && isProtocol(model.api)),
        fetchedAt: snapshot2.fetchedAt,
        online: snapshot2.online,
        ...snapshot2.staleReason === void 0 ? {} : { staleReason: snapshot2.staleReason }
      };
    } else {
      const doc = await readModelsDev(dir, { force, signal: options.signal });
      const entry = doc.provider(source.provider);
      if (entry === void 0) {
        throw new RpcError("models-helper/source-missing", `models.dev 中没有供应商 "${source.provider}"`, { provider: source.provider });
      }
      loaded = {
        source,
        label: entry.name ?? source.provider,
        models: entry.models.filter((model) => model.api !== void 0 && isProtocol(model.api)),
        fetchedAt: doc.fetchedAt,
        online: doc.online,
        ...doc.staleReason === void 0 ? {} : { staleReason: doc.staleReason }
      };
    }
  } catch (error) {
    if (error instanceof RpcError) throw error;
    throw new RpcError("models-helper/source-failed", `获取来源数据失败：${errorText(error)}`);
  }
  return loaded;
}
function groupSourceModels(models, api, baseURL) {
  const target = normalizeBaseURL(api, baseURL);
  return models.filter((model) => model.api === api && normalizeBaseURL(api, model.baseURL) === target);
}
function groupTemplateModels(catalog, template, api, baseURL) {
  const target = normalizeBaseURL(api, baseURL);
  return catalog.models(template).filter((model) => model.api === api && (model.baseUrl === void 0 || normalizeBaseURL(api, model.baseUrl) === target));
}
async function tryCatalog(ctx) {
  try {
    return await loadTemplateCatalog(ctx);
  } catch {
    return void 0;
  }
}
function bindingView(binding) {
  return {
    route: binding.route,
    source: binding.source,
    template: binding.template,
    api: binding.api,
    baseURL: binding.baseURL,
    autoIncludeNew: binding.autoIncludeNew,
    ...binding.lastSync === void 0 ? {} : { lastSync: binding.lastSync },
    locked: [...binding.locks]
  };
}
async function helperStatus(ctx) {
  const effective = effectiveConfig(ctx);
  const directory = routeDirectory(ctx);
  const bindings = readBindings(ctx);
  const ids = routeIds(ctx);
  const catalog = await tryCatalog(ctx);
  const state = await readState(ctx);
  for (const b of Object.values(bindings)) b.lastSync = state.routes[b.route]?.validatedAt ?? b.lastSync;
  const live = new Set(ctx.get("llm")?.listProviders?.().map((p) => p.id));
  const routes = [];
  const routeKeyEnv = /* @__PURE__ */ new Map();
  for (const id of ids) routeKeyEnv.set(id, effective.providers?.[id]?.apiKeyEnv || deriveKeyRef(id));
  for (const id of ids) {
    const profile = effective.providers?.[id];
    const entry = directory.get(id);
    const binding = bindings[id];
    const keyEnv = routeKeyEnv.get(id);
    const declared = entry?.declared === true;
    const sharedKeyWith = keyEnv === void 0 ? [] : [...ids].filter((other) => other !== id && routeKeyEnv.get(other) === keyEnv);
    routes.push({
      id,
      displayName: profile?.displayName ?? entry?.displayName ?? id,
      declared,
      ...keyEnv === void 0 ? {} : { apiKeyEnv: keyEnv },
      ...typeof profile?.api === "string" ? { api: profile.api } : {},
      ...typeof profile?.baseURL === "string" ? { baseURL: profile.baseURL } : {},
      canBind: !!profile && !binding && readOnly(ctx, id) === "unbound",
      modelIds: binding ? profile?.models?.map((m) => m.id) : void 0,
      configured: !!profile || live.has(id),
      modelCount: profile?.models?.length || catalog?.models(id).length || 0,
      bound: binding !== void 0,
      ...binding === void 0 ? {} : { binding: bindingView(binding) },
      ...sharedKeyWith.length > 0 ? { sharedKeyWith } : {}
    });
  }
  const template = catalog === void 0 ? { error: "已安装的 pi-ai 目录不可用" } : { ...catalog.version === void 0 ? {} : { version: catalog.version }, providers: catalog.providers() };
  let defaultSelection;
  try {
    const current = ctx.get("agentDefaultModel")?.currentSelection();
    if (current !== void 0) {
      defaultSelection = {
        provider: current.provider,
        model: current.model,
        ...current.reasoningEffort === void 0 ? {} : { reasoningEffort: String(current.reasoningEffort) }
      };
    }
  } catch {
  }
  const llm = llmDescriptor(ctx);
  return {
    routes,
    bindings: Object.values(bindings).map(bindingView),
    template,
    ...defaultSelection === void 0 ? {} : { defaultSelection },
    cache: await readCacheStatus(ctx),
    ...llm?.revision === void 0 ? {} : { llmRevision: llm.revision }
  };
}
var clones = /* @__PURE__ */ new WeakMap();
function clonePlans(ctx) {
  const map = clones.get(ctx) ?? /* @__PURE__ */ new Map();
  clones.set(ctx, map);
  return map;
}
function draftGroups(sourceModels, templateModels) {
  const groups = /* @__PURE__ */ new Map();
  let skipped = 0;
  const add = (api, baseURL) => {
    const normalized = normalizeBaseURL(api, baseURL ?? "") ?? "";
    const key = `${api}\0${normalized}`;
    let group = groups.get(key);
    if (group === void 0) {
      group = { api, baseURL: normalized, sourceModels: [], templateModels: [] };
      groups.set(key, group);
    }
    return group;
  };
  for (const model of sourceModels) {
    if (!isProtocol(model.api)) {
      skipped += 1;
      continue;
    }
    add(model.api, model.baseURL).sourceModels.push(model);
  }
  for (const model of templateModels) {
    if (!isProtocol(model.api)) {
      skipped += 1;
      continue;
    }
    add(model.api, model.baseUrl).templateModels.push(model);
  }
  return { groups: [...groups.values()], skipped };
}
function uniqueId(base, used) {
  if (!used.has(base)) return base;
  for (let index = 2; index < 100; index += 1) {
    const candidate = `${base}-${index}`;
    if (!used.has(candidate)) return candidate;
  }
  throw new RpcError("models-helper/route-id", `无法为 "${base}" 生成唯一的路由 id`);
}
async function clonePlan(ctx, args) {
  const provider = typeof args.provider === "string" ? args.provider : "";
  if (!routeIdOk(provider)) throw new RpcError("models-helper/bad-request", "provider 参数无效");
  const { revision, llmRevision } = settingsView(ctx);
  const effective = effectiveConfig(ctx);
  if (effective.providers?.[provider] === void 0) throw new RpcError("models-helper/route-missing", `llm-pi-ai 中没有供应商 "${provider}"`);
  if (isDeclared(ctx, provider)) throw new RpcError("models-helper/not-builtin", `"${provider}" 是自定义供应商，不能克隆；请使用「绑定参数来源」`);
  const requested = args.source === void 0 || args.source === null ? { kind: "models-dev", provider } : args.source;
  const source = requested.kind === "openrouter" ? { kind: "openrouter" } : { kind: requested.kind, provider: requested.provider };
  if (source.kind !== "models-dev" && source.kind !== "openrouter") throw new RpcError("models-helper/bad-request", "source 参数无效");
  if (source.kind === "models-dev" && !routeIdOk(source.provider)) throw new RpcError("models-helper/bad-request", "source.provider 参数无效");
  const catalog = await tryCatalog(ctx);
  if (catalog === void 0) throw new RpcError("models-helper/template-unavailable", "已安装的 pi-ai 目录不可用，无法读取模板");
  const templateModels = catalog.models(provider);
  if (templateModels.length === 0) throw new RpcError("models-helper/template-missing", `已安装目录中没有供应商 "${provider}"`);
  const loaded = await loadSource(ctx, source, { force: true });
  const drafted = draftGroups(loaded.models, templateModels);
  const drafts = drafted.groups.filter((group) => group.sourceModels.length > 0);
  const skipped = drafted.skipped + drafted.groups.length - drafts.length;
  if (drafts.length === 0) throw new RpcError("models-helper/no-groups", "来源数据中没有可用的协议分组");
  const usedIds = new Set(routeIds(ctx));
  const groups = drafts.map((draft) => {
    const plan2 = planGroup({ api: draft.api, sourceModels: draft.sourceModels, templateModels: draft.templateModels });
    const suffix = PROTOCOL_SUFFIX[draft.api];
    const suggestedId = uniqueId(`${provider}-${suffix}`, usedIds);
    usedIds.add(suggestedId);
    const displayName = effective.providers?.[provider]?.displayName ?? provider;
    return {
      api: draft.api,
      baseURL: draft.baseURL,
      suggestedId,
      suggestedName: `${displayName} · ${PROTOCOL_LABEL[draft.api]}`,
      autoIncludeNew: draft.sourceModels.length <= AUTO_INCLUDE_LIMIT,
      routeCompat: plan2.routeCompat,
      models: plan2.models,
      withheldCompat: plan2.withheldCompat,
      templateOnly: plan2.templateOnly,
      noTemplate: plan2.noTemplate
    };
  });
  groups.sort((a, b) => a.api === b.api ? a.baseURL.localeCompare(b.baseURL) : a.api.localeCompare(b.api));
  const plan = {
    planId: randomUUID5(),
    provider,
    source,
    sourceName: loaded.label,
    fetchedAt: iso(loaded.fetchedAt),
    online: loaded.online,
    ...loaded.staleReason === void 0 ? {} : { staleReason: loaded.staleReason },
    ...catalog.version === void 0 ? {} : { templateVersion: catalog.version },
    groups,
    ...skipped > 0 ? { warnings: [`skipped-groups:${skipped}`] } : { warnings: [] }
  };
  const plans = clonePlans(ctx);
  checkVersion(ctx, { revision, llmRevision });
  if (plans.size >= 8) plans.delete(plans.keys().next().value);
  plans.set(plan.planId, {
    plan: structuredClone(plan),
    revision,
    llmRevision,
    createdAt: Date.now(),
    trusted: templateModels.flatMap((m) => isProtocol(m.api) && m.baseUrl ? [normalizeBaseURL(m.api, m.baseUrl)] : [])
  });
  return plan;
}
async function cloneApply(ctx, args) {
  return exclusive(ctx, () => cloneApplyLocked(ctx, args));
}
async function cloneApplyLocked(ctx, args) {
  if (typeof args.provider !== "string" || !Array.isArray(args.groups)) throw new RpcError("models-helper/bad-request", "参数无效");
  const cached2 = args.planId && clonePlans(ctx).get(args.planId);
  if (!cached2 || cached2.plan.provider !== args.provider || !deepEqual2(cached2.plan.source, args.source) || Date.now() - cached2.createdAt > CLONE_CACHE_MS) {
    throw new RpcError("models-helper/plan-expired", "克隆计划已过期，请重新打开克隆向导");
  }
  if (args.groups.length === 0) throw new RpcError("models-helper/bad-request", "至少选择一个协议组");
  const settings = ctx.get("settings");
  const llm = llmDescriptor(ctx);
  if (settings === void 0 || llm === void 0) throw new RpcError("models-helper/unavailable", "settings 服务不可用");
  checkVersion(ctx, cached2);
  const existing = /* @__PURE__ */ new Set([...routeIds(ctx), ...Object.keys(readBindings(ctx))]);
  const usedIds = /* @__PURE__ */ new Set();
  const writes = [];
  for (const choice of args.groups) {
    const group = cached2.plan.groups.find((candidate) => candidate.api === choice.api && candidate.baseURL === choice.baseURL);
    if (group === void 0) throw new RpcError("models-helper/bad-request", "协议组与克隆计划不匹配，请重新打开向导");
    if (typeof choice.routeId !== "string" || !routeIdOk(choice.routeId)) throw new RpcError("models-helper/bad-request", `路由 id 无效：${String(choice.routeId)}`);
    if (existing.has(choice.routeId) || usedIds.has(choice.routeId)) throw new RpcError("models-helper/route-exists", `路由 id 已存在：${choice.routeId}`);
    usedIds.add(choice.routeId);
    const wanted = new Set(Array.isArray(choice.modelIds) ? choice.modelIds.filter((id) => typeof id === "string") : []);
    const models = group.models.filter((model) => wanted.has(model.id)).map((model) => ({ id: model.id, ...definedFields(model.fields) }));
    if (models.length !== wanted.size || models.some((m) => !safeId(m.id))) invalid();
    if (models.length === 0) throw new RpcError("models-helper/bad-request", "每个协议组至少选择一个模型");
    writes.push({ choice, group, models });
  }
  const credentials = ctx.get("credentials");
  const profiles = effectiveConfig(ctx).providers ?? {};
  const refs = writes.map((w) => deriveKeyRef(w.choice.routeId));
  const reserved = new Set([...existing].map((id) => profiles[id]?.apiKeyEnv || deriveKeyRef(id)));
  if (new Set(refs).size !== refs.length || refs.some((ref) => reserved.has(ref))) invalid();
  if (credentials) {
    for (const ref of refs) if (await credentials.resolve(ref)) invalid();
  }
  checkVersion(ctx, cached2);
  const ops = writes.map(({ choice, group, models }) => {
    const route = {
      displayName: typeof choice.displayName === "string" && choice.displayName.trim().length > 0 ? choice.displayName.trim() : group.suggestedName,
      api: group.api,
      baseURL: group.baseURL,
      models
    };
    route.apiKeyEnv = deriveKeyRef(choice.routeId);
    if (Object.keys(group.routeCompat).length > 0) route.compat = group.routeCompat;
    return { op: "set", path: ["providers", choice.routeId], value: route };
  });
  try {
    await settings.mutate(LLM_PI_AI_NS, ops, llm.revision);
  } catch (error) {
    if (/changed since it was read/.test(errorText(error))) {
      throw new RpcError("models-helper/revision", "模型配置已被其他窗口修改，请重新打开克隆向导", { reason: errorText(error) });
    }
    throw new RpcError("models-helper/write-failed", "写入 llm-pi-ai 失败");
  }
  clonePlans(ctx).delete(cached2.plan.planId);
  const sourceKey = credentials && args.copyKey === true ? await resolveCredential(credentials, apiKeyEnvOf(ctx, args.provider) ?? "") : void 0;
  const keys = [];
  for (const { choice } of writes) {
    const route = choice.routeId;
    const ref = deriveKeyRef(route);
    let status = credentials ? "source-missing" : "unavailable";
    if (credentials && sourceKey && cached2.trusted.includes(choice.baseURL)) {
      try {
        const profile = effectiveProfile(ctx, route);
        if (profile?.apiKeyEnv !== ref || profile.baseURL !== choice.baseURL || await credentials.resolve(ref)) invalid();
        await credentials.set(ref, sourceKey);
        status = "copied";
      } catch {
        status = "copy-failed";
      }
    }
    keys.push({ route, ref, status });
  }
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const bindings = writes.map(({ choice, group }) => ({
    route: choice.routeId,
    instanceId: randomUUID5(),
    source: cached2.plan.source,
    template: args.provider,
    api: group.api,
    baseURL: group.baseURL,
    autoIncludeNew: choice.autoIncludeNew === true,
    ...cached2.plan.online ? { lastSync: now } : {},
    locks: [],
    priceOverrides: {}
  }));
  try {
    await writeBindings(ctx, bindings);
  } catch {
    return { routes: writes.map((w) => w.choice.routeId), keys, warnings: ["binding-failed"] };
  }
  const snapshots = await readSnapshotFile(ctx);
  const prices = await readPriceFile(ctx);
  for (const { choice, group, models } of writes) {
    const plannedById = new Map(group.models.map((model) => [model.id, model]));
    const snapshotModels = {};
    const priceModels = {};
    for (const written of models) {
      const planned = plannedById.get(written.id);
      if (planned === void 0) continue;
      snapshotModels[written.id] = definedFields(planned.fields);
      if (planned.price !== void 0) priceModels[written.id] = planned.price;
    }
    snapshots.routes[choice.routeId] = { at: now, models: snapshotModels, identity: routeIdentity(ctx, choice.routeId) };
    prices.routes[choice.routeId] = {
      fetchedAt: cached2.plan.fetchedAt,
      online: cached2.plan.online,
      ...cached2.plan.staleReason === void 0 ? {} : { staleReason: cached2.plan.staleReason },
      models: priceModels
    };
  }
  await writeSnapshotFile(ctx, snapshots);
  await writePriceFile(ctx, prices);
  const warnings = [];
  const result = { routes: writes.map((entry) => entry.choice.routeId), keys, warnings };
  const selection = ctx.get("agentDefaultModel")?.currentSelection();
  if (selection !== void 0 && selection.provider === args.provider) {
    const target = writes.find((entry) => entry.models.some((model) => model.id === selection.model));
    if (target !== void 0) {
      result.defaultSuggestion = {
        provider: target.choice.routeId,
        model: selection.model,
        ...selection.reasoningEffort === void 0 ? {} : { reasoningEffort: String(selection.reasoningEffort) }
      };
    }
  }
  return result;
}
async function bindOptions(ctx, args) {
  const route = typeof args.route === "string" ? args.route : "";
  if (!routeIdOk(route)) throw new RpcError("models-helper/bad-request", "route 参数无效");
  const profile = effectiveProfile(ctx, route);
  if (profile === void 0) throw new RpcError("models-helper/route-missing", `llm-pi-ai 中没有供应商 "${route}"`);
  if (readOnly(ctx, route) !== "unbound") throw new RpcError("models-helper/not-declared", "该目录不能安全绑定");
  if (readBindings(ctx)[route] !== void 0) throw new RpcError("models-helper/already-bound", `"${route}" 已绑定参数来源`);
  const api = isProtocol(profile.api) ? profile.api : void 0;
  const baseURL = typeof profile.baseURL === "string" ? profile.baseURL : void 0;
  if (api === void 0 || baseURL === void 0) throw new RpcError("models-helper/not-declared", "该路由缺少 api 或 baseURL，无法匹配来源");
  const doc = await readModelsDev(cacheDirOf(ctx), { force: true });
  const sources = [];
  for (const providerId of doc.providerIds) {
    const entry = doc.provider(providerId);
    if (entry === void 0) continue;
    const count2 = groupSourceModels(entry.models, api, baseURL).length;
    if (count2 > 0) sources.push({ source: { kind: "models-dev", provider: providerId }, label: entry.name ?? providerId, modelCount: count2 });
  }
  sources.sort((a, b) => b.modelCount - a.modelCount);
  if (api === "openai-completions" && (baseURL.includes("openrouter.ai") || route === "openrouter")) {
    const openrouter = await loadSource(ctx, { kind: "openrouter" }, { force: false });
    const count2 = groupSourceModels(openrouter.models, api, baseURL).length;
    if (count2 > 0) sources.unshift({ source: { kind: "openrouter" }, label: "OpenRouter API", modelCount: count2 });
  }
  if (sources.length === 0) throw new RpcError("models-helper/no-source", "没有找到与该路由协议组匹配的来源；请检查 api 与 baseURL");
  const catalog = await tryCatalog(ctx);
  const templates = [];
  if (catalog !== void 0) {
    for (const providerId of catalog.providers()) {
      if (groupTemplateModels(catalog, providerId, api, baseURL).length > 0) templates.push(providerId);
    }
    if (templates.length === 0) {
      for (const providerId of catalog.providers()) {
        if (catalog.models(providerId).some((model) => model.api === api)) templates.push(providerId);
      }
    }
  }
  return { route, api, baseURL, sources, templates };
}
async function bindingBind(ctx, args) {
  const route = typeof args.route === "string" ? args.route : "";
  const option = args.option;
  if (!routeIdOk(route) || option === void 0) throw new RpcError("models-helper/bad-request", "参数无效");
  const profile = effectiveProfile(ctx, route);
  if (profile === void 0) throw new RpcError("models-helper/route-missing", `llm-pi-ai 中没有供应商 "${route}"`);
  if (readOnly(ctx, route) !== "unbound") throw new RpcError("models-helper/not-declared", "该目录不能安全绑定");
  if (readBindings(ctx)[route] !== void 0) throw new RpcError("models-helper/already-bound", "该路由已绑定参数来源");
  const api = isProtocol(option.api) ? option.api : void 0;
  if (api === void 0 || typeof option.baseURL !== "string" || typeof option.template !== "string") throw new RpcError("models-helper/bad-request", "绑定参数无效");
  if (profile.api !== void 0 && profile.api !== api) throw new RpcError("models-helper/bad-request", "绑定的协议与路由的 api 不一致");
  const binding = {
    route,
    instanceId: randomUUID5(),
    source: option.source?.kind === "openrouter" ? { kind: "openrouter" } : { kind: "models-dev", provider: option.source?.provider ?? "" },
    template: option.template,
    api,
    baseURL: option.baseURL,
    autoIncludeNew: false,
    locks: [],
    priceOverrides: {}
  };
  if (!option.source || option.source.kind !== "openrouter" && (option.source.kind !== "models-dev" || !safeId(option.source.provider)) || readOnly(ctx, route, binding)) invalid();
  const version = settingsView(ctx);
  const loaded = await fetchCatalog(ctx, binding, void 0, async () => void 0, new AbortController().signal);
  const matches2 = groupSourceModels(loaded.models, api, binding.baseURL);
  const catalog = await tryCatalog(ctx);
  if (!matches2.length || !catalog || !groupTemplateModels(catalog, binding.template, api, binding.baseURL).length)
    throw new RpcError("models-helper/no-source", "没有可用来源或模板");
  binding.autoIncludeNew = matches2.length <= AUTO_INCLUDE_LIMIT;
  await exclusive(ctx, async () => {
    checkVersion(ctx, version);
    await changeBinding(ctx, route, binding);
  });
  const diff = (await bindingDiff(ctx, { route }, "ui", void 0, loaded)).results[0];
  return { binding: bindingView(binding), diff };
}
var APPLY_FIELDS2 = new Set(MODEL_FIELDS);
async function checkedBinding(ctx, args) {
  const route = typeof args.route === "string" ? args.route : "";
  const view = checkReviewedVersion(ctx, args);
  if (view) {
    if (!safeId(route)) invalid();
    const group = groupFor(view.config, route);
    if (group) await authorized(ctx, await readState(ctx), group);
    checkVersion(ctx, view);
  }
  const binding = readBindings(ctx)[route];
  if (!binding) throw new RpcError("models-helper/not-bound", `"${route}" 尚未绑定参数来源`);
  if (view && readOnly(ctx, route, binding)) stale();
  return binding;
}
async function saveBindingEdit(ctx, binding, args) {
  checkReviewedVersion(ctx, args);
  try {
    await writeBinding(ctx, binding, args.revision);
  } catch (error) {
    if (args.revision !== void 0 && /changed since it was read/.test(String(error))) stale();
    throw error;
  }
}
async function bindingSetAutoInclude(ctx, args) {
  return exclusive(ctx, () => bindingSetAutoIncludeLocked(ctx, args));
}
async function bindingSetAutoIncludeLocked(ctx, args) {
  const binding = await checkedBinding(ctx, args);
  if (typeof args.autoIncludeNew !== "boolean") throw new RpcError("models-helper/bad-request", "autoIncludeNew 参数无效");
  binding.autoIncludeNew = args.autoIncludeNew;
  await saveBindingEdit(ctx, binding, args);
  return bindingView(binding);
}
async function bindingLock(ctx, args) {
  return exclusive(ctx, () => bindingLockLocked(ctx, args));
}
async function bindingLockLocked(ctx, args) {
  const binding = await checkedBinding(ctx, args);
  if (args.revision !== void 0 && (!safeId(args.model) || typeof args.locked !== "boolean")) invalid();
  if (typeof args.model !== "string" || !APPLY_FIELDS2.has(args.field)) throw new RpcError("models-helper/bad-request", "锁参数无效");
  const key = lockKey(args.model, args.field);
  const locks = new Set(binding.locks);
  if (args.locked) locks.add(key);
  else locks.delete(key);
  binding.locks = [...locks].sort();
  await saveBindingEdit(ctx, binding, args);
  return { locked: binding.locks };
}
async function bindingUnbind(ctx, args) {
  return exclusive(ctx, () => bindingUnbindLocked(ctx, args));
}
async function bindingUnbindLocked(ctx, args) {
  checkReviewedVersion(ctx, args);
  const route = typeof args.route === "string" ? args.route : "";
  if (readBindings(ctx)[route] === void 0) throw new RpcError("models-helper/not-bound", `"${route}" 尚未绑定参数来源`);
  await changeBinding(ctx, route);
  return {};
}
async function changeBinding(ctx, route, next) {
  const view = settingsView(ctx);
  const { config, revision, ns } = view;
  const group = groupFor(config, route);
  const affected = new Set(group?.members.map((m) => m.routeId) ?? [route]);
  const bindings = readBindings(ctx);
  for (const id of affected) {
    const binding = bindings[id];
    if (binding) cancelCatalog(ctx, binding, group);
  }
  clearPlans(ctx, affected);
  const state = await readState(ctx);
  const before = digest(config);
  if (group) {
    const generation = group.generation;
    await revokeMembership(ctx, config, state, group, route);
    if (state.authority === before) {
      state.pendingUnbind = { before, generation };
      state.authority = digest(config);
    }
  }
  delete state.routes[route];
  await saveState(ctx, state);
  const path2 = ["bindings", route];
  try {
    checkVersion(ctx, view);
    await ctx.get("settings").mutate(ns, [
      ...group ? [{ op: "set", path: ["sync"], value: config }] : [],
      next ? { op: "set", path: path2, value: next } : { op: "unset", path: path2 }
    ], revision);
  } catch (error) {
    if (/changed since it was read/.test(String(error))) stale();
    throw error;
  }
  const actual = readBindings(ctx)[route];
  if (groupFor(settingsView(ctx).config, route) || (next ? actual?.instanceId !== next.instanceId : !!actual)) stale();
  if (state.pendingUnbind) {
    delete state.pendingUnbind;
    await saveState(ctx, state);
  }
  const snapshots = await readSnapshotFile(ctx);
  if (snapshots.routes[route]) {
    delete snapshots.routes[route];
    await writeSnapshotFile(ctx, snapshots);
  }
  const prices = await readPriceFile(ctx);
  if (prices.routes[route]) {
    delete prices.routes[route];
    await writePriceFile(ctx, prices);
  }
}
function keyInUse(ctx, ref) {
  const profiles = effectiveConfig(ctx).providers ?? {};
  return routeIds(ctx).some((id) => (profiles[id]?.apiKeyEnv || deriveKeyRef(id)) === ref);
}
async function discardKeyCopy(ctx, credentials, ref, value, created) {
  try {
    const current = await credentials.resolve(ref);
    if (current === void 0) return true;
    if (!created || current.value !== value || !llmDescriptor(ctx) || !ctx.get("llm") || keyInUse(ctx, ref)) return false;
    await credentials.unset(ref);
    return await credentials.resolve(ref) === void 0;
  } catch {
    return false;
  }
}
async function separateKey(ctx, args) {
  return exclusive(ctx, () => separateKeyLocked(ctx, args));
}
async function separateKeyLocked(ctx, args) {
  const route = typeof args.route === "string" ? args.route : "";
  const view = checkReviewedVersion(ctx, args);
  if (!routeIdOk(route)) throw new RpcError("models-helper/bad-request", "route 参数无效");
  if (!isDeclared(ctx, route)) throw new RpcError("models-helper/not-declared", "只有自定义供应商才能拆分密钥引用");
  const settings = ctx.get("settings");
  const llm = llmDescriptor(ctx);
  const credentials = ctx.get("credentials");
  if (settings === void 0 || llm === void 0) throw new RpcError("models-helper/unavailable", "settings 服务不可用");
  if (credentials === void 0) throw new RpcError("models-helper/unavailable", "credentials 服务不可用");
  const currentRef = apiKeyEnvOf(ctx, route);
  const targetRef = deriveKeyRef(route);
  if (currentRef === targetRef) return { ref: targetRef, copied: false };
  if (keyInUse(ctx, targetRef) || await credentials.resolve(targetRef)) invalid();
  const value = currentRef === void 0 ? void 0 : await resolveCredential(credentials, currentRef);
  if (currentRef === void 0 || value === void 0) {
    throw new RpcError("models-helper/key-missing", `无法读取 ${currentRef ?? "当前"} 的密钥；请先在模型页为这个路由填写 API key`);
  }
  if (view) {
    const group = groupFor(view.config, route);
    if (group) await authorized(ctx, await readState(ctx), group);
  }
  const checkRoute = () => {
    if (view) checkVersion(ctx, view);
    if (llmDescriptor(ctx)?.revision !== llm.revision || !isDeclared(ctx, route) || apiKeyEnvOf(ctx, route) !== currentRef || keyInUse(ctx, targetRef)) stale();
  };
  if (await resolveCredential(credentials, currentRef) !== value || await credentials.resolve(targetRef)) stale();
  checkRoute();
  let created = false;
  try {
    await credentials.set(targetRef, value);
    created = true;
    if (await resolveCredential(credentials, targetRef) !== value || await resolveCredential(credentials, currentRef) !== value) stale();
    checkRoute();
    await settings.mutate(LLM_PI_AI_NS, [{ op: "set", path: ["providers", route, "apiKeyEnv"], value: targetRef }], llm.revision);
  } catch (error) {
    if (!await discardKeyCopy(ctx, credentials, targetRef, value, created)) {
      throw new RpcError("models-helper/key-copy-partial", "独立密钥可能已写入，请核对路由的密钥引用和凭据");
    }
    if (!created) throw new RpcError("models-helper/key-copy-failed", "复制密钥失败");
    if (error instanceof RpcError && error.code === "models-helper/revision" || /changed since it was read/.test(errorText(error))) stale();
    throw new RpcError("models-helper/write-failed", "写入 llm-pi-ai 失败");
  }
  return { ref: targetRef, copied: true };
}
async function cacheRefresh(ctx) {
  const dir = cacheDirOf(ctx);
  const reasons = [];
  let online = true;
  try {
    const doc = await readModelsDev(dir, { force: true });
    if (!doc.online) {
      online = false;
      reasons.push(doc.staleReason ?? "models.dev 未在线获取");
    }
  } catch (error) {
    online = false;
    reasons.push(errorText(error));
  }
  try {
    const snapshot2 = await readOpenRouter(dir, { force: true });
    if (!snapshot2.online) {
      online = false;
      reasons.push(snapshot2.staleReason ?? "OpenRouter 未在线获取");
    }
  } catch (error) {
    online = false;
    reasons.push(errorText(error));
  }
  return {
    cache: await readCacheStatus(ctx),
    online,
    ...reasons.length === 0 ? {} : { staleReason: reasons.join("；") }
  };
}
async function useDefaultModel(ctx, args) {
  const service = ctx.get("agentDefaultModel");
  if (service === void 0) throw new RpcError("models-helper/default-model-unavailable", "agentDefaultModel 服务不可用");
  if (typeof args.provider !== "string" || typeof args.model !== "string") throw new RpcError("models-helper/bad-request", "参数无效");
  await service.saveSelection({
    provider: args.provider,
    model: args.model,
    ...args.reasoningEffort === void 0 ? {} : { reasoningEffort: args.reasoningEffort }
  });
  return { applied: true };
}

// src/host/tool-summary.ts
var MAX_ROUTES = 100;
var MAX_BINDINGS = 100;
var MAX_RESULTS = 20;
var MAX_MODELS_PER_ROUTE = 20;
var MAX_TOTAL_MODELS = 120;
var MAX_PRICE_CHANGES = 10;
var MAX_SELECTION = 100;
var MAX_VALUE_CHARS = 140;
var MAX_ISSUES = 5;
var MAX_SHARED_KEYS = 10;
function compactReason(text) {
  if (/^(offline|empty|incomplete|shrink|source-conflict|template-missing|unavailable)$/.test(text)) return text;
  return text.match(/\bHTTP [1-5]\d\d\b/)?.[0] ?? "source-failed";
}
function compactIssue({ modelId, reason, detail }) {
  const safe = /^[a-zA-Z0-9_][a-zA-Z0-9._+:/@-]{0,139}$/.test(modelId) && !modelId.includes("://");
  return { modelId: safe ? modelId : "[redacted]", reason, ...detail ? { detail } : {} };
}
function compactValue(value) {
  if (value === void 0) return { truncated: false };
  let text;
  try {
    text = JSON.stringify(value, function(_key, item) {
      if (typeof item === "number" && (!Number.isFinite(item) || Object.is(item, -0)) || item === void 0 && Array.isArray(this) || typeof item === "function" || typeof item === "symbol") {
        throw new Error("Invalid field value");
      }
      return item;
    });
    if (text.length <= MAX_VALUE_CHARS) return { value: JSON.parse(text), truncated: false };
  } catch {
    return { preview: "[unserializable]", truncated: true };
  }
  return { preview: `${text.slice(0, MAX_VALUE_CHARS - 1)}…`, truncated: true };
}
function compactFields(row) {
  return row.fields.map((field) => ({
    field: field.field,
    provenance: field.provenance,
    old: compactValue(field.old),
    new: compactValue(field.new)
  }));
}
function compactModel(row) {
  return { id: row.id, kind: row.kind, defaultChecked: row.defaultChecked, fields: compactFields(row) };
}
function compactPrice(price) {
  return compactValue(price);
}
function cacheEntry(entry) {
  return {
    ...entry.fetchedAt === void 0 ? {} : { fetchedAt: entry.fetchedAt },
    ...entry.checkedAt === void 0 ? {} : { checkedAt: entry.checkedAt },
    ...entry.staleReason ? { staleReason: compactReason(entry.staleReason) } : {}
  };
}
function summaryOfStatus(status) {
  const defaultProvider = status.defaultSelection?.provider;
  const relevant = status.routes.filter((route) => route.configured !== false && route.modelCount > 0 || route.bound || route.id === defaultProvider || (route.sharedKeyWith?.length ?? 0) > 0);
  const routes = relevant.slice(0, MAX_ROUTES).map((route) => ({
    id: route.id,
    displayName: route.displayName,
    declared: route.declared,
    modelCount: route.modelCount,
    bound: route.bound,
    ...route.api === void 0 ? {} : { api: route.api },
    ...route.baseURL === void 0 ? {} : { baseURL: route.baseURL },
    ...route.sharedKeyWith === void 0 || route.sharedKeyWith.length === 0 ? {} : { sharedKeyWith: route.sharedKeyWith.slice(0, MAX_SHARED_KEYS) },
    ...route.orphanBinding === true ? { orphanBinding: true } : {}
  }));
  const bindings = status.bindings.slice(0, MAX_BINDINGS).map((binding) => ({
    route: binding.route,
    source: binding.source,
    template: binding.template,
    api: binding.api,
    autoIncludeNew: binding.autoIncludeNew,
    ...binding.lastSync === void 0 ? {} : { lastSync: binding.lastSync },
    lockedCount: binding.locked.length
  }));
  const truncated = {};
  if (relevant.length > routes.length) truncated.routes = relevant.length - routes.length;
  if (status.bindings.length > bindings.length) truncated.bindings = status.bindings.length - bindings.length;
  const template = status.template.error !== void 0 ? { error: "template-missing" } : {
    ...status.template.version === void 0 ? {} : { version: status.template.version },
    providerCount: status.template.providers?.length ?? 0
  };
  const current = status.defaultSelection;
  return {
    template,
    ...current ? { defaultModel: {
      provider: current.provider,
      model: current.model,
      ...current.reasoningEffort === void 0 ? {} : { reasoningEffort: current.reasoningEffort }
    } } : {},
    cache: { modelsDev: cacheEntry(status.cache.modelsDev), openrouter: cacheEntry(status.cache.openrouter) },
    routes,
    bindings,
    ...status.llmRevision === void 0 ? {} : { llmRevision: status.llmRevision },
    ...Object.keys(truncated).length === 0 ? {} : { truncated }
  };
}
function countSelection(selection) {
  let add = 0;
  let update = 0;
  let remove = 0;
  let fields = 0;
  for (const item of selection) {
    if (item.mode === "add") add += 1;
    else if (item.mode === "remove") remove += 1;
    else {
      update += 1;
      fields += item.fields?.length ?? 0;
    }
  }
  return { add, update, remove, fields };
}
function truncationOf(rows, shown, prices, shownPrices, issues) {
  const truncated = {};
  if (rows > shown) truncated.models = rows - shown;
  if (prices > shownPrices) truncated.priceChanges = prices - shownPrices;
  if (issues > MAX_ISSUES) truncated.issues = issues - MAX_ISSUES;
  return Object.keys(truncated).length === 0 ? void 0 : truncated;
}
function summarizeRoute(diff, remaining) {
  const rows = [...diff.added, ...diff.updates, ...diff.conflicts, ...diff.candidates, ...diff.removed];
  const shown = Math.min(rows.length, MAX_MODELS_PER_ROUTE, remaining);
  const priceChanges = diff.priceChanges.slice(0, MAX_PRICE_CHANGES);
  const suggested = diff.error === void 0 ? defaultApplySelection(diff) : [];
  const issues = [...diff.catalog?.issues ?? []].sort((a, b) => Number(a.reason === "protocol-unverified") - Number(b.reason === "protocol-unverified"));
  const truncated = truncationOf(rows.length, shown, diff.priceChanges.length, priceChanges.length, issues.length);
  return {
    used: shown,
    row: {
      route: diff.route,
      source: diff.source,
      template: diff.template,
      api: diff.api,
      online: diff.online,
      fetchedAt: diff.fetchedAt,
      ...diff.staleReason ? { staleReason: compactReason(diff.staleReason) } : {},
      ...diff.warning ? { warning: compactReason(diff.warning) } : {},
      ...diff.error ? { error: compactReason(diff.error) } : {},
      ...diff.catalog?.access ? { access: diff.catalog.access } : {},
      ...issues.length ? { issues: issues.slice(0, MAX_ISSUES).map(compactIssue) } : {},
      revision: diff.revision,
      ...diff.planId ? { planId: diff.planId } : {},
      counts: {
        added: diff.added.length,
        candidates: diff.candidates.length,
        updates: diff.updates.length,
        conflicts: diff.conflicts.length,
        removed: diff.removed.length,
        priceChanges: diff.priceChanges.length,
        locked: diff.locked.length
      },
      models: rows.slice(0, shown).map(compactModel),
      priceChanges: priceChanges.map((change) => ({
        id: change.id,
        old: compactPrice(change.old),
        new: compactPrice(change.new),
        overridden: change.overridden
      })),
      ...suggested.length === 0 ? {} : suggested.length <= MAX_SELECTION ? { suggestedSelection: suggested } : { suggestedSelectionOmitted: true },
      ...truncated === void 0 ? {} : { truncated }
    }
  };
}
function summaryOfCheck(result) {
  const selected = result.results.slice(0, MAX_RESULTS);
  let remaining = MAX_TOTAL_MODELS;
  const results = [];
  for (const diff of selected) {
    const summarized = summarizeRoute(diff, remaining);
    remaining -= summarized.used;
    results.push(summarized.row);
  }
  return {
    results,
    ...result.results.length > results.length ? { truncated: { results: result.results.length - results.length } } : {}
  };
}

// src/host/tools.ts
var STATUS_TOOL = "models_helper_status";
var CHECK_TOOL = "models_helper_check";
var APPLY_TOOL = "models_helper_apply";
function asRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value : void 0;
}
function renderJson(_args, value) {
  return [{ type: "text", text: JSON.stringify(value, null, 2) }];
}
var TOOL_ERROR_TEXT = {
  "models-helper/refresh-required": "The diff is no longer available. Call models_helper_check first, then apply with its planId and revision.",
  "models-helper/revision": "The configuration changed since the check. Call models_helper_check again and apply the new revision.",
  "models-helper/not-bound": "That provider has no metadata source bound. Bind a source in Settings → Models first.",
  "models-helper/bad-request": "The arguments were rejected; check the tool parameters.",
  "models-helper/selection-invalid": "The selection does not match the specified plan. Call models_helper_check again and use the suggested selection or a subset of its rows.",
  "models-helper/no-selection": "There is nothing to apply for that route.",
  "models-helper/write-failed": "Writing the provider configuration failed. Check the Host log for details.",
  "models-helper/unavailable": "A required service is unavailable; reload the plugin or DSH.",
  "models-helper/source-failed": "Fetching the metadata source failed; retry later.",
  "models-helper/empty-route": "Applying would leave the route with no models, so it was cancelled."
};
function toolFailure(error) {
  if (error instanceof RpcError) {
    const text = TOOL_ERROR_TEXT[error.code] ?? "The models helper operation failed.";
    return new Error(`${text} (${error.code})`);
  }
  return new Error("Model operation failed. Check the Host status.");
}
async function runTool(work) {
  try {
    return await work();
  } catch (error) {
    throw toolFailure(error);
  }
}
function parseCheckArgs(raw) {
  const a = asRecord(raw);
  if (!a || [a.route, a.groupId, a.modelId].some((v) => v !== void 0 && (typeof v !== "string" || !v))) {
    throw new RpcError("models-helper/bad-request", "check 参数无效");
  }
  return { route: a.route, groupId: a.groupId, modelId: a.modelId };
}
function parseSelection(value) {
  if (!Array.isArray(value)) throw new RpcError("models-helper/bad-request", "selection 参数无效");
  return value.map((item) => {
    const row = asRecord(item);
    if (row === void 0) throw new RpcError("models-helper/bad-request", "selection 项无效");
    if (typeof row.id !== "string" || row.id.length === 0) throw new RpcError("models-helper/bad-request", "selection.id 无效");
    if (row.mode !== "add" && row.mode !== "update" && row.mode !== "remove") {
      throw new RpcError("models-helper/bad-request", "selection.mode 无效");
    }
    if (row.fields === void 0) return { id: row.id, mode: row.mode };
    if (!Array.isArray(row.fields) || row.fields.some((field) => typeof field !== "string" || !MODEL_FIELDS.includes(field))) {
      throw new RpcError("models-helper/bad-request", "selection.fields 无效");
    }
    return { id: row.id, mode: row.mode, fields: row.fields };
  });
}
function parseApplyArgs(raw) {
  const args = asRecord(raw);
  if (args === void 0) throw new RpcError("models-helper/bad-request", "apply 参数无效");
  if (typeof args.route !== "string" || args.route.length === 0) {
    throw new RpcError("models-helper/bad-request", "route 参数无效");
  }
  if (typeof args.revision !== "number" || !Number.isFinite(args.revision)) {
    throw new RpcError("models-helper/bad-request", "revision 参数无效");
  }
  if (args.accept !== void 0 && args.accept !== "recommended") {
    throw new RpcError("models-helper/bad-request", "accept 参数无效");
  }
  if (args.accept !== void 0 && args.selection !== void 0) {
    throw new RpcError("models-helper/bad-request", "accept 与 selection 不能同时提供");
  }
  const selection = args.selection === void 0 ? void 0 : parseSelection(args.selection);
  return {
    route: args.route,
    revision: args.revision,
    planId: typeof args.planId === "string" ? args.planId : void 0,
    ...args.accept === "recommended" ? { accept: "recommended" } : {},
    ...selection === void 0 ? {} : { selection }
  };
}
function routeOf2(raw) {
  const args = asRecord(raw);
  const route = args?.route;
  return typeof route === "string" && route.length > 0 ? route : void 0;
}
function selectionOf(raw) {
  const args = asRecord(raw);
  if (!Array.isArray(args?.selection)) return void 0;
  const selection = [];
  for (const item of args.selection) {
    const row = asRecord(item);
    if (row === void 0 || typeof row.id !== "string") continue;
    if (row.mode !== "add" && row.mode !== "update" && row.mode !== "remove") continue;
    const fields = Array.isArray(row.fields) ? row.fields.filter((field) => typeof field === "string" && MODEL_FIELDS.includes(field)) : void 0;
    selection.push({ id: row.id, mode: row.mode, ...fields === void 0 ? {} : { fields } });
  }
  return selection;
}
function askDecision(ctx, raw) {
  const route = routeOf2(raw);
  const label = route ?? "the selected provider";
  const explicit = selectionOf(raw);
  const recent = route === void 0 ? void 0 : toolPlan(ctx, route, asRecord(raw)?.planId);
  const selection = explicit ?? (recent === void 0 ? [] : defaultApplySelection(recent.diff));
  const counts = countSelection(selection);
  const en = `Apply model changes to ${label}: ${counts.add} added, ${counts.update} updated (${counts.fields} fields), ${counts.remove} removed.`;
  const zh = `将模型更改应用到 ${label}：新增 ${counts.add} 个、更新 ${counts.update} 个（${counts.fields} 个字段）、删除 ${counts.remove} 个。`;
  return { kind: "ask", reason: en, displayReason: { en, zh } };
}
function statusTool(ctx) {
  return {
    name: STATUS_TOOL,
    description: "List configured pi-ai model providers, their metadata-source bindings, template availability, cached source fetch times, and the current default model. Reads local state only.",
    parameters: { type: "object", properties: {}, additionalProperties: false },
    output: { schema: { type: "object", additionalProperties: true }, render: renderJson },
    execute: () => runTool(async () => summaryOfStatus(await helperStatus(ctx)))
  };
}
function checkTool(ctx) {
  return {
    name: CHECK_TOOL,
    description: "Check a route, one model on a route, a confirmed provider group, or all bindings. Uses the configured public or authorized account catalog. Fetches the source online and falls back to cached data on failure, refreshing the local price snapshot. Returns grouped changes, the planId and revision, and a recommended selection. Does not change provider configuration.",
    parameters: {
      type: "object",
      properties: {
        groupId: { type: "string", description: "Confirmed group. Do not combine with route." },
        modelId: { type: "string", description: "Check only this model. Requires route." },
        route: {
          type: "string",
          description: "Provider route id, such as openrouter-custom. Omit to check every bound provider."
        }
      },
      additionalProperties: false
    },
    output: { schema: { type: "object", additionalProperties: true }, render: renderJson },
    execute: (raw) => runTool(async () => {
      const args = parseCheckArgs(raw);
      const result = await bindingDiff(ctx, args, "tool");
      return summaryOfCheck(result);
    })
  };
}
function applyTool(ctx) {
  return {
    name: APPLY_TOOL,
    description: 'Apply a checked diff to one provider model list. Use the planId and revision returned by models_helper_check; the call asks the user for approval before writing. Pass accept="recommended" for the recommended selection, or an explicit selection from the specified plan.',
    parameters: {
      type: "object",
      properties: {
        route: {
          type: "string",
          description: "Provider route id whose checked diff should be applied."
        },
        planId: { type: "string", description: "Exact planId returned by models_helper_check." },
        revision: {
          type: "number",
          description: "The revision returned by the most recent models_helper_check for this route."
        },
        accept: {
          type: "string",
          enum: ["recommended"],
          description: "Apply the same default selection as the Models page. Do not combine with selection."
        },
        selection: {
          type: "array",
          description: "Explicit rows from the specified plan. Do not combine with accept.",
          items: {
            type: "object",
            properties: {
              id: { type: "string", description: "Model id from the diff." },
              mode: { type: "string", enum: ["add", "update", "remove"], description: "Row kind from the diff." },
              fields: {
                type: "array",
                description: "For update rows, the fields to take from the source.",
                items: { type: "string", enum: [...MODEL_FIELDS] }
              }
            },
            required: ["id", "mode"],
            additionalProperties: false
          }
        }
      },
      required: ["route", "revision", "planId"],
      additionalProperties: false
    },
    output: { schema: { type: "object", additionalProperties: true }, render: renderJson },
    execute: (raw) => runTool(async () => {
      const args = parseApplyArgs(raw);
      const recent = toolPlan(ctx, args.route, args.planId);
      if (recent === void 0) {
        throw new RpcError("models-helper/refresh-required", "请先执行检查更新");
      }
      if (args.revision !== recent.revision) {
        throw new RpcError("models-helper/revision", "检查结果已变化，请重新检查更新");
      }
      const selection = args.selection ?? defaultApplySelection(recent.diff);
      if (selection.length === 0) throw new RpcError("models-helper/no-selection", "没有可应用的内容");
      const result = await bindingApply(ctx, {
        route: args.route,
        revision: args.revision,
        selection,
        planId: args.planId
      }, "tool");
      return result;
    })
  };
}
function registerAgentTools(ctx, host = ctx) {
  const tools = ctx.get("tools");
  if (tools === void 0) return () => void 0;
  const disposers = [];
  for (const definition of [statusTool(host), checkTool(host), applyTool(host)]) {
    try {
      disposers.push(tools.register(definition));
    } catch (error) {
      ctx.logger.warn("models-helper: cannot register tool %s: %s", definition.name, error instanceof Error ? error.message : String(error));
    }
  }
  const off = ctx.on("tools/pre-execute", (exec, next) => {
    if (exec.name !== APPLY_TOOL) return next();
    return askDecision(host, exec.arguments);
  });
  return () => {
    off();
    for (const dispose of disposers) dispose();
  };
}

// src/host/index.ts
var name = "dsh-models-helper";
var Config = Schema.object({
  sync: Schema.dict(Schema.any()).default({}).volatile().description("Confirmed account groups, catalog permissions and opt-in update policies."),
  bindings: Schema.dict(Schema.any()).default({}).volatile().description("Custom pi-ai routes bound to a metadata source, keyed by route id."),
  priceOverrides: Schema.dict(Schema.dict(Schema.any())).default({}).volatile().description("Manual unit-price overrides (USD per 1M tokens), keyed by route id and model id.")
});
function apply(ctx) {
  ctx.effect(() => () => {
    resetTemplateCatalog();
    clearPlans(ctx);
  }, "models-helper: template cache");
  const scheduler = startScheduler(ctx);
  ctx.effect(() => scheduler.dispose, "models-helper: scheduled updates");
  ctx.inject(["connection"], (scoped) => {
    const connection = scoped.get("connection");
    if (connection === void 0) return;
    const dispose = registerRpc(connection, {
      "preferences.get": () => readPreferences(ctx),
      "preferences.change": (args) => changePreference(ctx, args),
      "helper.status": () => helperStatus(ctx),
      "cache.refresh": () => cacheRefresh(ctx),
      "clone.plan": (args) => clonePlan(ctx, args),
      "clone.apply": (args) => cloneApply(ctx, args),
      "bind.options": (args) => bindOptions(ctx, args),
      "binding.bind": (args) => bindingBind(ctx, args),
      "binding.diff": (args, signal) => bindingDiff(ctx, args, "ui", signal),
      "groups.list": () => groupsList(ctx),
      "catalog.list": (args) => catalogList(ctx, args),
      "catalog.public": (args, signal) => publicCatalog(ctx, args, signal),
      "credentials.preview": (args) => previewKeys(ctx, args),
      "credentials.replace": (args) => {
        scheduler.cancel();
        return replaceKeys(ctx, args);
      },
      "updates.confirmPrices": (args) => confirmPrices(ctx, args),
      "updates.apply": (args) => applyPlans(ctx, args),
      "updates.history": () => history(ctx),
      "updates.pending": () => pendingUpdates(ctx),
      "updates.previewUndo": (args) => previewUndo(ctx, args),
      "updates.undo": (args) => undo(ctx, args),
      "groups.save": (args) => {
        scheduler.cancel();
        return editGroups(ctx, { method: "groups.save", args });
      },
      "groups.migrate": (args) => editGroups(ctx, { method: "groups.migrate", args }),
      "groups.policy": (args) => {
        scheduler.cancel();
        return editGroups(ctx, { method: "groups.policy", args });
      },
      "groups.authorize": (args) => {
        scheduler.cancel();
        return editGroups(ctx, { method: "groups.authorize", args });
      },
      "groups.ignore": (args) => {
        scheduler.cancel();
        return editGroups(ctx, { method: "groups.ignore", args });
      },
      "groups.map": (args) => editGroups(ctx, { method: "groups.map", args }),
      "sync.configure": (args) => {
        scheduler.cancel();
        return editGroups(ctx, { method: "sync.configure", args });
      },
      "binding.apply": (args) => bindingApply(ctx, args),
      "binding.lock": (args) => {
        scheduler.cancel();
        return bindingLock(ctx, args);
      },
      "binding.setAutoInclude": (args) => bindingSetAutoInclude(ctx, args),
      "binding.unbind": (args) => {
        scheduler.cancel();
        return bindingUnbind(ctx, args);
      },
      "route.separateKey": (args) => {
        scheduler.cancel();
        return separateKey(ctx, args);
      },
      "defaultModel.use": (args) => useDefaultModel(ctx, args),
      "prices.list": () => pricesList(ctx),
      "prices.setOverride": (args) => setPriceOverride(ctx, args)
    }, ctx.logger);
    scoped.effect(() => dispose, "models-helper: rpc route");
  });
  ctx.inject(["tools"], (scoped) => {
    const dispose = registerAgentTools(scoped, ctx);
    scoped.effect(() => dispose, "models-helper: agent tools");
  });
  ctx.inject(["sessionProjections"], (scoped) => {
    const registry = scoped.get("sessionProjections");
    if (registry === void 0) return;
    for (const definition of [usageTotalsProjection, usageTurnsProjection]) {
      void registry.register(definition).catch((error) => {
        ctx.logger.warn("models-helper: cannot register projection %s: %s", definition.key, error instanceof Error ? error.message : String(error));
      });
    }
  });
}
export {
  Config,
  apply,
  name
};
