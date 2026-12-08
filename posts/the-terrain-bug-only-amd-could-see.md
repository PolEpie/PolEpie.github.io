---
title: The terrain bug only AMD could see
date: 2026-12-08
description: A terrain glitch that only showed up on two AMD cards, the ugly workaround I almost shipped, and the one-line idea that actually fixed it.
---

This is the story of a bug I couldn't see, a fix I didn't understand, and a code review that changed how I work.

## A bug only my friend could see

My friend Poisson got a new PC with an AMD card. Right after the switch, he started complaining about weird artifacts on the terrain in s&box: slivers and seams wherever two materials blended. He [opened an issue](https://github.com/Facepunch/sbox-public/issues/11291) with videos and a repro project.

![Terrain on an AMD RX 9000 card: thin holes and seams cut through the ground along tile edges](artifacts.jpg)

The terrain looked like it was made of tiles with gaps between them: thin holes where you could see straight through the ground.

I was sure it was something on his side, his water or some setting. Nobody else we worked with had it, and neither did I. Only him and one other person on the Discord. Both had cards from AMD's newest series: an RX 9070 XT and an RX 9060 XT.

## Nobody else was going to fix it

A few months later I had started digging into s&box and sending pull requests, and I kept coming back to that issue. A bug that almost nobody can reproduce is a bug that nobody fixes. If I didn't do it, no one would.

So I used my friend and the other guy who had the issue as meat proxies. I would change something, send them a build, and they would tell me if the terrain still looked broken. We kept going like that until one day the artifacts were gone.

## The fix that wasn't a fix

I had a "fix". It came mostly from my AI, and it was ugly, but it worked on his machine and I was convinced it was good.

![The workaround diff: a texel and mip normalisation function in terrain.shader](workaround-diff.png)

Look at it. It computes a mip level from the vertex spacing and the texture size, and the comment blames the hardware for "zeroing denormal floats". What is that texel normalisation even doing? I couldn't have told you then.

I sent it to one of the developers. The reply was cold, but it was right:

> Fixing an issue means looking into the root cause and addressing that instead of patching something. You are going to save yourself a lot of wasted time and confusion if you start thinking of problems this way.

It stung, and it made me look at what I had actually done. It was a patch: magic code that hid the problem under it, and that I couldn't explain myself.

## The real cause: non-uniform indexing

So I went back and dug further, this time looking for a clean explanation. And I finally found it.

The terrain shader picks each material's texture from a bindless array, using an index that comes from the terrain's control map. Neighbouring vertices can use different materials, so inside one GPU wave, different lanes can ask for different textures. That index is *non-uniform*.

The shader never said so. On NVIDIA it didn't matter: the hardware reads the right texture for each lane anyway. My friend's AMD card read the index once and used that texture for the whole wave. Every vertex that wanted another material got displaced with the wrong heights, and that's the slivers he saw at every blend.

The fix is to tell the GPU the truth, with `NonUniformResourceIndex`:

```hlsl
// Before: the index is assumed to be the same for the whole wave
Bindless::GetTexture2D( baseMat.nho_texid )

// After: each lane may use a different texture
g_bindless_Texture2D[ NonUniformResourceIndex( baseMat.nho_texid ) ]
```

No magic numbers, no mip maths. Just one missing annotation.

## Rejected, and fixed better

I sent that in [a pull request](https://github.com/Facepunch/sbox-public/pull/11688). It got turned down. A bit later, Matt fixed the problem more cleanly by rewriting the bindless API along the same idea, so the right thing happens without every shader having to remember it.

My code didn't get merged. But the bug got fixed for the right reason, and I understood exactly why.

## What it taught me

I can't let the AI write the fix for me. It can help me search and try things, but I have to find a cause that makes sense and understand every line I send. Since then I've worked that way, and it has helped me a lot.
