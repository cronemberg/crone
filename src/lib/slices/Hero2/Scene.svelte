<script lang="ts">
    import { Canvas } from "@threlte/core";
    import Shapes from "./Shapes.svelte";

    export let autoCycle = true;
</script>

<Canvas shadows>
    <Shapes {autoCycle} />
</Canvas>