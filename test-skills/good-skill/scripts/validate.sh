#!/bin/bash
# Validate component structure
echo "Checking component files..."
find src -name "*.tsx" -type f | while read file; do
  if ! grep -q "export default" "$file"; then
    echo "Warning: $file has no default export"
  fi
done
echo "Validation complete."
