---
title: A simple issue often hides a cascade of bugs
date: 2026-06-27
description: 'A report that just said "my trees don''t show up" turned out to be four separate bugs in the clutter and MapInstance systems of s&box.'
---

"The trees don't show up." That was the whole bug report. It took four fixes and two pull requests to make it true.

## The setup

Our map was built in its own project. To play it in our gamemode, we loaded it through a `MapInstance` component.

The map's trees were painted with the clutter system. In the map project they looked fine. In our gamemode, through the `MapInstance`, there were no trees at all.

After a few complaints from my mapper, I decided to find out why.

## Bug 1: the trees were never published

The first thing I noticed was that only some models made it into the published map: the ones placed by hand. None of the painted trees were there.

When you publish a map, s&box scans the scene for the models it references and publishes them with it. But the clutter system stores its data as a binary blob. The scanner can't read inside a blob, so it found no reference to any of my tree models, and they were left out.

I added an `IBlobReference` interface so a blob can list the assets it uses in plain text. Now the scanner sees every model I painted.

## Bug 2: MapInstance ignored the clutter data

I published again. Still no trees.

I kept digging and found that `MapInstance` never loaded the scene's binary blob data at all. The clutter was saved in the map, but nothing ever read it back. So I made `MapInstance` load it.

## Bug 3: only one tree

Next try: exactly one tree. Strange, but a useful clue: it was the one tree model that was also placed by hand somewhere in the scene.

The clutter system loaded its models with `ResourceLibrary.Get`, which only finds a model if it has already been loaded and cached. The hand-placed tree was cached, so it showed. All the others weren't, so they didn't.

Switching to `Model.Load` fixed it, and finally my trees showed up.

I was really happy and opened [my pull request](https://github.com/Facepunch/sbox-public/pull/11338), convinced I had found everything. I wasn't the only one working on it, either: two or three other pull requests tried to tackle the same problem at the time, but none of them fixed all of it.

## Bug 4: trees that never leave

Then I tested one more thing. I disabled the `MapInstance`, and the trees stayed. When I enabled it again, every tree was added one more time. Each toggle added another full copy of the forest.

It was a mess, and I was facing yet another bug.

The problem was how `MapInstance` applies its data to the scene's systems: it was never designed to be switched on and off. That led to [a second pull request](https://github.com/Facepunch/sbox-public/pull/11344), which changes how `MapInstance` works.

I built a transient overlay: the map's system data sits on top of the scene's own data instead of being merged into it. Both stay valid while the map is enabled, and when you disable the `MapInstance` the overlay is removed cleanly, with no leftover trees.

## What it taught me

What looked like a one-line bug was four bugs stacked on top of each other: publishing, loading, caching and lifetime. Each fix only revealed the next one. Now when something looks simple, I test every way it can be used before I call it done, not only the one that was reported.

Big thanks to Anto, who supported me through every attempt, pointed me at the problems I hadn't seen yet, and took my work upstream as the final fix.
