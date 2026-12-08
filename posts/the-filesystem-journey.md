---
title: The filesystem journey
date: 2026-10-07
description: How a slow shader check in s&box led me to a filesystem problem I had already seen in Garry's Mod, and how my shader compile went from 20 minutes to 20 seconds.
---

This one started small: opening my s&box project felt slow. It took me a few months, and two issues on GitHub, to work out why.

## Part 1: shaders that take forever to check

My project has around 100 shaders. Every time I opened it, s&box checked whether each one was up to date, and that alone took roughly **600 ms per shader**. Nothing was compiled; it was only checking.

I opened [an issue about it](https://github.com/Facepunch/sbox-public/issues/11617). At that point I didn't really know what I had found. I could see that the check was slow, not why, so I didn't dig any further.

## Part 2: a problem I had seen before

A few months later I was determined to understand it, and I spent a night on it. The problem was deeper than shaders: it was `filesystem_stdio`, the engine's file system. I had already seen the same thing in Garry's Mod while contributing to [HolyLib](https://github.com/RaphaelIT7/gmod-holylib).

The engine keeps a list of search paths: your project, every Library you add, every mount, the core content and more. When you ask for a file by relative path, it tries every search path in order until one has it. It never remembers where it found a file, and it never remembers that a file wasn't there.

For shaders this hurts a lot. To check a shader, the engine reads the whole HLSL and looks up every `#include` again from the start. Here is a single `#include "common/shared.hlsl"` in my project:

```
#1  miss <project>\Assets\common\shared.hlsl
#2  miss <project>\Libraries\xaz.hit_shapes\Assets\common\shared.hlsl
#3  miss <project>\Libraries\UnityImporter\Assets\common\shared.hlsl
...
#13 miss <game>\mount\se3\assets\common\shared.hlsl
#14 miss <game>\mount\quake\assets\common\shared.hlsl
...
#18 miss <game>\core\common\shared.hlsl
...
#23 miss <game>\addons\menu\transients\common\shared.hlsl
```

That's 23 failed checks for one include, and the file is only found on a second pass through the list. This repeats for every include, in every program of every shader. Every Library I add to the project is one more search path, so every lookup gets slower as the project grows.

I wrote all of this up in [a second issue](https://github.com/Facepunch/sbox-public/issues/12042), with the trace above and a few suggestions: cache each resolved path, cache the misses too, and look up shader includes in `shaders/` first.

That issue got the shader check fixed: Matt made verification fast again. But that was only part of the problem. The file system itself still walked every search path for every lookup.

## Part 3: just as I predicted

Then mounts arrived in s&box. Each mounted game adds more search paths, and every lookup got slower again, exactly as the issue had warned. People soon started saying that mounts were slowing their games down.

So I kept going. The same problem was also behind my shader compile time, which was already terrible: about **20 minutes** to compile my shaders. Here is a Superluminal capture of a shader compile. Everything in yellow is a filesystem call:

![Superluminal capture of a shader compile, with filesystem calls in yellow](superluminal.png)

Most of the compile wasn't compiling at all. It was the shader compiler asking the file system for includes, and the file system checking every search path one by one, every time.

## The fix

The fix landed as "Cache Windows filesystem search paths and shader include lookups": the engine now remembers where it found a file, so it no longer walks every search path on each lookup.

![Commit: Cache Windows filesystem search paths and shader include lookups](fix-commit.png)

My shader compile went from **20 minutes to 20 seconds**.

## What I took from it

- When something is slow, profile it before guessing. The yellow in that capture told me more than months of "it feels slow".
- A small slowdown you don't understand can be the visible part of something bigger. My first issue was right that something was wrong, but wrong about what.
- Garry's Mod taught me more than Lua. Having seen this exact problem in Source before is what made me recognise it here.
